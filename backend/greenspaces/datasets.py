"""Private dataset staging, review, and atomic publication workflow."""
import csv
import hashlib
import io
import json
import math
import ntpath

from django.contrib.gis.gdal.error import GDALException
from django.contrib.gis.geos import GEOSGeometry, Point
from django.contrib.gis.geos.error import GEOSException
from django.core import signing
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from .csv_schema import COLUMNS, CsvFileError, Issue, parse_csv
from .dataset_storage import read_source, read_upload, source_path, write_source
from .models import (AdministrativeArea, DatasetAuditLog, DatasetUpload, GreenSpace,
                     GreenSpaceCategory, PendingGreenSpace, ValidationResult)

TOKEN_SALT = "petaling-gis.dataset-publication.v2"
TOKEN_MAX_AGE = 24 * 60 * 60
SYNC_MODES = {"update_insert", "replace_all", "add_only"}


class DatasetProblem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def visible_datasets(user):
    query = DatasetUpload.objects.select_related("scope_area")
    return query.all() if user.is_superuser else query.filter(administrator=user)


def locked_dataset(user, dataset_id):
    dataset = visible_datasets(user).select_for_update().filter(pk=dataset_id).first()
    if dataset is None:
        raise DatasetProblem("Dataset not found.", 404)
    return dataset


def _audit(dataset, administrator, action, **summary):
    DatasetAuditLog.objects.create(dataset=dataset, administrator=administrator, action=action, summary=summary)


def create_dataset(user, upload, sync_mode="update_insert", scope_area_id=None):
    if sync_mode not in SYNC_MODES:
        raise DatasetProblem("Choose Update Existing + Insert New, Replace All Records, or Add New Only.")
    scope_area = None
    if sync_mode == "replace_all":
        try:
            scope_area = AdministrativeArea.objects.get(pk=int(scope_area_id))
        except (TypeError, ValueError, AdministrativeArea.DoesNotExist) as exc:
            raise DatasetProblem("Choose the area whose published records may be replaced.") from exc
    elif scope_area_id not in (None, ""):
        try:
            scope_area = AdministrativeArea.objects.get(pk=int(scope_area_id))
        except (TypeError, ValueError, AdministrativeArea.DoesNotExist) as exc:
            raise DatasetProblem("The selected administrative area does not exist.") from exc
    raw = read_upload(upload)
    file_name = ntpath.basename(upload.name)
    if not file_name or len(file_name) > 255:
        raise DatasetProblem("Use a filename no longer than 255 characters.")
    path = None
    try:
        with transaction.atomic():
            dataset = DatasetUpload.objects.create(administrator=user, file_name=file_name,
                                                   sync_mode=sync_mode, scope_area=scope_area)
            path = write_source(dataset.pk, raw)
            _audit(dataset, user, "csv_uploaded", file_name=file_name, sync_mode=sync_mode,
                   scope_area_id=scope_area.pk if scope_area else None)
    except BaseException:
        if path is not None:
            path.unlink(missing_ok=True)
        raise
    return dataset


def prepare_records(raw, lock_references=False):
    """Validate the existing CSV contract and construct unsaved GIS records."""
    try:
        batch = parse_csv(raw)
    except CsvFileError as exc:
        return 0, [], [Issue(None, "_file", str(exc))]
    areas = AdministrativeArea.objects.filter(pk__in={row.values["area_id"] for row in batch.rows}).order_by("pk")
    categories = GreenSpaceCategory.objects.filter(pk__in={row.values["category_id"] for row in batch.rows}).order_by("pk")
    if lock_references:
        areas, categories = areas.select_for_update(), categories.select_for_update()
    area_ids = set(areas.values_list("pk", flat=True))
    category_ids = set(categories.values_list("pk", flat=True))
    issues, records, seen = list(batch.issues), [], set()
    for row in batch.rows:
        values, invalid = row.values, False
        for field, known in (("area_id", area_ids), ("category_id", category_ids)):
            if values[field] not in known:
                issues.append(Issue(row.row_number, field, "This reference ID does not exist; choose one from the lookup list."))
                invalid = True
        if invalid:
            continue
        try:
            geometry = (GEOSGeometry(values["geometry_wkt"], srid=4326) if values["geometry_wkt"]
                        else Point(float(values["longitude"]), float(values["latitude"]), srid=4326))
            if geometry.hasz:
                raise ValidationError("Use two-dimensional WGS84 geometry.")
            record = GreenSpace(**{field: values[field] for field in (
                "name", "area_id", "category_id", "area_size", "facilities", "description", "latitude", "longitude",
                "image_url", "image_attribution",
            )}, geometry=geometry)
            record.full_clean(exclude={"area", "category", "dataset"}, validate_unique=False,
                              validate_constraints=False)
        except (GEOSException, GDALException, ValueError, TypeError):
            issues.append(Issue(row.row_number, "geometry_wkt", "Geometry could not be read. Check the WKT in QGIS."))
            continue
        except ValidationError as exc:
            details = exc.message_dict if hasattr(exc, "message_dict") else {"geometry_wkt": exc.messages}
            for field, messages in details.items():
                issues.append(Issue(row.row_number, "geometry_wkt" if field in {"geometry", "__all__"} else field,
                                    " ".join(messages)))
            continue
        key = (record.name.casefold(), record.area_id, record.category_id, record.geometry.wkt)
        if key in seen:
            issues.append(Issue(row.row_number, "name", "Duplicate name, area, category, and geometry within this file."))
            continue
        seen.add(key)
        record._source_row_number = row.row_number
        record._source_green_space_id = values["green_space_id"] or None
        records.append(record)
    return batch.total_records, records, issues


def _source_rows(raw):
    try:
        text = raw.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text, newline=""), strict=True)
        return [(i, {column: (row.get(column) or "").strip() for column in COLUMNS})
                for i, row in enumerate(reader, start=2) if row and any((v or "").strip() for v in row.values())]
    except (UnicodeDecodeError, csv.Error, AttributeError):
        return []


def _pending_csv(pending_rows):
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(COLUMNS)
    for row in pending_rows:
        payload = row.payload or {}
        writer.writerow([payload.get(column, "") for column in COLUMNS])
    return out.getvalue().encode("utf-8")


def _pending_signature(dataset):
    rows = list(dataset.pending_records.order_by("row_number", "pending_id").values(
        "row_number", "existing_green_space_id", "operation", "payload"))
    body = json.dumps(rows, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(body.encode("utf-8")).hexdigest()


def _possible_duplicate(record, excluded_id):
    for candidate in GreenSpace.objects.exclude(pk=excluded_id).filter(
            geometry__dwithin=(record.geometry, 0.0006)).only("pk", "name", "geometry")[:100]:
        a, b = record.geometry.centroid, candidate.geometry.centroid
        same_name_nearby = candidate.name.casefold() == record.name.casefold() and math.hypot(a.x - b.x, a.y - b.y) <= 0.0006
        same_location = math.hypot((a.x - b.x) * 0.9, a.y - b.y) <= 0.00009
        if same_name_nearby or same_location:
            return candidate.pk
    return None


def _refresh_pending(dataset, administrator):
    rows = list(dataset.pending_records.order_by("row_number", "pending_id"))
    if not rows:
        raise DatasetProblem("There are no pending rows to validate.")
    raw = _pending_csv(rows)
    total, records, issues = prepare_records(raw)
    csv_row_to_pending = {index + 2: row for index, row in enumerate(rows)}
    errors_by_row = {}
    for issue in issues:
        pending_row = csv_row_to_pending.get(issue.row_number) if issue.row_number is not None else None
        row_number = pending_row.row_number if pending_row else issue.row_number
        errors_by_row.setdefault(row_number, []).append({"field_name": issue.field_name,
                                                                 "error_message": issue.error_message})
    record_by_row = {csv_row_to_pending[record._source_row_number].row_number: record for record in records}
    warnings_by_row = {}
    operations_by_row = {}
    actual_by_row = {}
    checked_records = []
    for row in rows:
        payload = row.payload or {}
        row_id = payload.get("green_space_id")
        existing = GreenSpace.objects.filter(pk=row_id).first() if row_id else None
        operation = "insert"
        warning_list = []
        row_errors = errors_by_row.get(row.row_number, [])
        if row_id and existing is None:
            row_errors.append({"field_name": "green_space_id",
                               "error_message": "This green-space ID does not exist in the published dataset."})
        if dataset.sync_mode == "replace_all" and existing and existing.area_id != dataset.scope_area_id:
            row_errors.append({"field_name": "green_space_id",
                               "error_message": "This record is outside the selected replacement area."})
        if existing:
            if dataset.sync_mode == "add_only":
                operation = "skip"
                warning_list.append({"field_name": "green_space_id", "error_message": "This record already exists and will be skipped in Add New Only mode."})
            else:
                operation = "update"
        record = record_by_row.get(row.row_number)
        if record:
            duplicate_id = _possible_duplicate(record, existing.pk if existing else None)
            if duplicate_id:
                warning_list.append({"field_name": "geometry_wkt", "error_message": f"Possible duplicate location near published record {duplicate_id}. Review the map location before synchronization."})
            centroid = record.geometry.centroid
            for prior_row, prior_record in checked_records:
                prior = prior_record.geometry.centroid
                if math.hypot((centroid.x - prior.x) * 0.9, centroid.y - prior.y) <= 0.00009:
                    warning_list.append({"field_name": "geometry_wkt", "error_message": f"Possible duplicate location near CSV row {prior_row}. Review both records before synchronization."})
                    break
            checked_records.append((row.row_number, record))
        errors_by_row[row.row_number] = row_errors
        warnings_by_row[row.row_number] = warning_list
        operations_by_row[row.row_number] = operation if record else "invalid"
        actual_by_row[row.row_number] = existing.pk if existing else None
    # Structural or row validation issues from parse_csv are already included by prepare_records.
    error_count = sum(len(items) for items in errors_by_row.values()) + sum(1 for issue in issues if issue.row_number is None)
    valid_count = sum(1 for row in rows if not errors_by_row[row.row_number] and operations_by_row[row.row_number] != "invalid")
    if dataset.sync_mode == "replace_all":
        present_ids = {actual_by_row[row.row_number] for row in rows if actual_by_row[row.row_number]}
        dataset.delete_count = GreenSpace.objects.filter(area_id=dataset.scope_area_id).exclude(pk__in=present_ids).count()
    else:
        dataset.delete_count = 0
    dataset.add_count = sum(1 for row in rows if operations_by_row[row.row_number] == "insert" and not errors_by_row[row.row_number])
    dataset.update_count = sum(1 for row in rows if operations_by_row[row.row_number] == "update" and not errors_by_row[row.row_number])
    for row in rows:
        row.errors = errors_by_row[row.row_number]
        row.warnings = warnings_by_row[row.row_number]
        row.operation = operations_by_row[row.row_number]
        row.existing_green_space_id = actual_by_row[row.row_number]
    PendingGreenSpace.objects.bulk_update(rows, ["errors", "warnings", "operation", "existing_green_space_id"])
    ValidationResult.objects.filter(dataset=dataset).delete()
    issue_rows = []
    for issue in issues:
        issue_rows.append(ValidationResult(dataset=dataset, row_number=issue.row_number, field_name=issue.field_name,
            error_message=issue.error_message, severity="error", validation_status="invalid"))
    for row in rows:
        for warning in row.warnings:
            issue_rows.append(ValidationResult(dataset=dataset, row_number=row.row_number,
                field_name=warning["field_name"], error_message=warning["error_message"],
                severity="warning", validation_status="review"))
    ValidationResult.objects.bulk_create(issue_rows, batch_size=500)
    dataset.total_records = len(rows)
    dataset.valid_records = valid_count
    dataset.invalid_records = max(0, len(rows) - valid_count) + (1 if any(i.row_number is None for i in issues) else 0)
    dataset.status = "invalid" if error_count else "validated"
    dataset.published_count_before = GreenSpace.objects.count()
    dataset.save(update_fields=["total_records", "valid_records", "invalid_records", "status", "add_count", "update_count", "delete_count", "published_count_before"])
    _audit(dataset, administrator, "dataset_validated", total=dataset.total_records, valid=valid_count,
           invalid=dataset.invalid_records, warnings=sum(len(row.warnings) for row in rows))
    token = None if error_count else signing.dumps({"dataset_id": dataset.pk, "signature": _pending_signature(dataset)}, salt=TOKEN_SALT)
    return dataset, token


def validate_dataset(user, dataset_id):
    with transaction.atomic():
        dataset = locked_dataset(user, dataset_id)
        if dataset.status in {"published", "discarded"}:
            raise DatasetProblem("This dataset is already closed and cannot be revalidated.", 409)
        if not dataset.pending_records.exists():
            raw = read_source(dataset.pk)
            # Validate file shape before creating any pending rows.
            try:
                parse_csv(raw)
            except CsvFileError as exc:
                ValidationResult.objects.filter(dataset=dataset).delete()
                ValidationResult.objects.create(dataset=dataset, row_number=None, field_name="_file",
                    error_message=str(exc), severity="error", validation_status="invalid")
                dataset.status = "invalid"
                dataset.total_records = dataset.valid_records = dataset.invalid_records = 0
                dataset.save(update_fields=["status", "total_records", "valid_records", "invalid_records"])
                _audit(dataset, user, "dataset_validation_failed", reason=str(exc))
                return dataset, None
            source = _source_rows(raw)
            PendingGreenSpace.objects.bulk_create([
                PendingGreenSpace(dataset=dataset, row_number=row_number, payload=payload)
                for row_number, payload in source
            ], batch_size=500)
        dataset.status = "pending"
        dataset.save(update_fields=["status"])
        return _refresh_pending(dataset, user)


def edit_pending_record(user, dataset_id, pending_id, payload):
    with transaction.atomic():
        dataset = locked_dataset(user, dataset_id)
        if dataset.status in {"published", "discarded"}:
            raise DatasetProblem("This dataset is closed and cannot be edited.", 409)
        row = dataset.pending_records.select_for_update().filter(pk=pending_id).first()
        if row is None:
            raise DatasetProblem("Pending record not found.", 404)
        unknown = set(payload) - set(COLUMNS)
        if unknown:
            raise DatasetProblem("The edit contains unsupported fields.")
        row.payload = {**(row.payload or {}), **{k: str(v) if v is not None else "" for k, v in payload.items()}}
        row.errors, row.warnings, row.operation = [], [], "pending"
        row.save(update_fields=["payload", "errors", "warnings", "operation"])
        dataset.status = "pending"
        dataset.save(update_fields=["status"])
        ValidationResult.objects.filter(dataset=dataset).delete()
        _audit(dataset, user, "pending_record_edited", row_number=row.row_number)
    return row


def delete_pending_record(user, dataset_id, pending_id):
    with transaction.atomic():
        dataset = locked_dataset(user, dataset_id)
        if dataset.status in {"published", "discarded"}:
            raise DatasetProblem("This dataset is closed and cannot be edited.", 409)
        row = dataset.pending_records.select_for_update().filter(pk=pending_id).first()
        if row is None:
            raise DatasetProblem("Pending record not found.", 404)
        row_number = row.row_number
        row.delete()
        dataset.total_records = dataset.pending_records.count()
        dataset.status = "pending"
        dataset.save(update_fields=["status", "total_records"])
        ValidationResult.objects.filter(dataset=dataset).delete()
        _audit(dataset, user, "pending_record_deleted", row_number=row_number)


def discard_dataset(user, dataset_id):
    path = source_path(dataset_id)
    with transaction.atomic():
        dataset = locked_dataset(user, dataset_id)
        if dataset.status == "published":
            raise DatasetProblem("A published dataset cannot be discarded. Its publication is retained.", 409)
        _audit(dataset, user, "dataset_discarded", pending_records=dataset.pending_records.count())
        dataset.pending_records.all().delete()
        ValidationResult.objects.filter(dataset=dataset).delete()
        dataset.status = "discarded"
        dataset.save(update_fields=["status"])
    path.unlink(missing_ok=True)
    return dataset


def sync_dataset(user, dataset_id, token):
    if not isinstance(token, str) or not token or len(token) > 4096:
        raise DatasetProblem("Review and validate the pending dataset before synchronization.")
    try:
        approved = signing.loads(token, salt=TOKEN_SALT, max_age=TOKEN_MAX_AGE)
    except signing.BadSignature as exc:
        raise DatasetProblem("The approval is invalid or expired. Validate the pending data again.", 409) from exc
    if not isinstance(approved, dict) or approved.get("dataset_id") != dataset_id:
        raise DatasetProblem("The approval belongs to a different dataset.", 409)
    try:
      with transaction.atomic():
        dataset = locked_dataset(user, dataset_id)
        if dataset.status == "published":
            return dataset, True
        if dataset.status != "validated":
            raise DatasetProblem("The pending dataset must pass validation before synchronization.", 409)
        if approved.get("signature") != _pending_signature(dataset):
            raise DatasetProblem("Pending rows changed after validation. Validate them again before synchronization.", 409)
        rows = list(dataset.pending_records.select_for_update().order_by("row_number", "pending_id"))
        if any(row.errors or row.operation == "invalid" for row in rows):
            raise DatasetProblem("Correct all pending-record errors before synchronization.", 409)
        if dataset.sync_mode == "replace_all" and not dataset.scope_area_id:
            raise DatasetProblem("Select a replacement area before synchronization.", 409)
        before = GreenSpace.objects.count()
        row_area_ids = {int(r.payload["area_id"]) for r in rows if str(r.payload.get("area_id", "")).isdigit()}
        row_category_ids = {int(r.payload["category_id"]) for r in rows if str(r.payload.get("category_id", "")).isdigit()}
        areas = set(AdministrativeArea.objects.filter(pk__in=row_area_ids).values_list("pk", flat=True))
        categories = set(GreenSpaceCategory.objects.filter(pk__in=row_category_ids).values_list("pk", flat=True))
        touched_ids = set()
        for row in rows:
            data = row.payload
            if int(data.get("area_id", 0)) not in areas or int(data.get("category_id", 0)) not in categories:
                raise DatasetProblem("An area or category reference changed. Validate the dataset again.", 409)
            if dataset.sync_mode == "replace_all" and int(data["area_id"]) != dataset.scope_area_id:
                raise DatasetProblem("Every row in a replacement CSV must belong to the selected area.", 409)
        if dataset.sync_mode == "replace_all":
            for row in rows:
                if row.existing_green_space_id:
                    touched_ids.add(row.existing_green_space_id)
            GreenSpace.objects.filter(area_id=dataset.scope_area_id).exclude(pk__in=touched_ids).delete()
        for row in rows:
            if row.operation == "skip":
                continue
            d = row.payload
            geometry = GEOSGeometry(d["geometry_wkt"], srid=4326) if d.get("geometry_wkt") else Point(
                float(d["longitude"]), float(d["latitude"]), srid=4326)
            target = (GreenSpace.objects.select_for_update().filter(pk=row.existing_green_space_id).first()
                      if row.operation == "update" and row.existing_green_space_id else None)
            if row.operation == "update" and target is None:
                raise DatasetProblem("A published record changed after validation. Review and validate the dataset again.", 409)
            if target is None:
                target = GreenSpace()
            for field in ("name", "area_id", "category_id", "area_size", "facilities", "description",
                          "image_url", "image_attribution", "latitude", "longitude"):
                value = d.get(field, "")
                setattr(target, field, (value or None) if field in {"area_size", "latitude", "longitude"} else value)
            target.geometry = geometry
            target.dataset = dataset
            target.full_clean(exclude={"area", "category", "dataset"}, validate_unique=False, validate_constraints=False)
            target.save()
        after = GreenSpace.objects.count()
        dataset.published_count_before = before
        dataset.published_count_after = after
        dataset.published_at = timezone.now()
        dataset.status = "published"
        dataset.save(update_fields=["published_count_before", "published_count_after", "published_at", "status"])
        _audit(dataset, user, "dataset_synchronized", mode=dataset.sync_mode, added=dataset.add_count,
               updated=dataset.update_count, deleted=dataset.delete_count, count_before=before, count_after=after)
    except (IntegrityError, ValidationError, GEOSException, GDALException) as exc:
        raise DatasetProblem("Synchronization failed. The transaction was rolled back and published records were kept unchanged.", 409) from exc
    return dataset, False


# Compatibility for existing callers; publication is the explicit sync action.
import_dataset = sync_dataset
