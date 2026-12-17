import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("greenspaces", "0002_greenspace_photo_fields"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField("datasetupload", "sync_mode", models.CharField(default="update_insert", max_length=30)),
        migrations.AddField("datasetupload", "scope_area", models.ForeignKey(blank=True, db_column="scope_area_id", null=True, on_delete=django.db.models.deletion.PROTECT, related_name="dataset_uploads", to="greenspaces.administrativearea")),
        migrations.AddField("datasetupload", "add_count", models.PositiveIntegerField(default=0)),
        migrations.AddField("datasetupload", "update_count", models.PositiveIntegerField(default=0)),
        migrations.AddField("datasetupload", "delete_count", models.PositiveIntegerField(default=0)),
        migrations.AddField("datasetupload", "published_count_before", models.PositiveIntegerField(blank=True, null=True)),
        migrations.AddField("datasetupload", "published_count_after", models.PositiveIntegerField(blank=True, null=True)),
        migrations.AddField("datasetupload", "published_at", models.DateTimeField(blank=True, null=True)),
        migrations.CreateModel(
            name="PendingGreenSpace",
            fields=[
                ("pending_id", models.AutoField(primary_key=True, serialize=False)),
                ("row_number", models.PositiveIntegerField()),
                ("existing_green_space_id", models.PositiveIntegerField(blank=True, null=True)),
                ("operation", models.CharField(default="insert", max_length=12)),
                ("payload", models.JSONField(default=dict)),
                ("errors", models.JSONField(blank=True, default=list)),
                ("warnings", models.JSONField(blank=True, default=list)),
                ("dataset", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="pending_records", to="greenspaces.datasetupload")),
            ],
            options={
                "db_table": "pending_green_space",
                "ordering": ["row_number", "pending_id"],
                "constraints": [models.UniqueConstraint(fields=("dataset", "row_number"), name="pending_row_once")],
            },
        ),
        migrations.CreateModel(
            name="DatasetAuditLog",
            fields=[
                ("audit_id", models.AutoField(primary_key=True, serialize=False)),
                ("action", models.CharField(max_length=40)),
                ("summary", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("administrator", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to=settings.AUTH_USER_MODEL)),
                ("dataset", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="greenspaces.datasetupload")),
            ],
            options={"db_table": "dataset_audit_log", "ordering": ["-created_at", "-audit_id"]},
        ),
    ]
