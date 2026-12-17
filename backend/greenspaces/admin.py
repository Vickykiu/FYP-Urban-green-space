from django.contrib import admin
from django.contrib.gis.admin import GISModelAdmin

from .models import AdministrativeArea, DatasetAuditLog, GreenSpace, GreenSpaceCategory
from .forms import GreenSpaceForm


@admin.register(AdministrativeArea)
class AdministrativeAreaAdmin(GISModelAdmin):
    list_display = ("area_name", "area_type")
    search_fields = ("area_name",)


@admin.register(GreenSpaceCategory)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("category_name",)
    search_fields = ("category_name",)


@admin.register(GreenSpace)
class GreenSpaceAdmin(admin.ModelAdmin):
    form = GreenSpaceForm
    list_display = ("name", "area", "category")
    list_filter = ("area", "category")
    search_fields = ("name", "description")
    list_select_related = ("area", "category")
    readonly_fields = ("dataset",)
    fields = (*GreenSpaceForm.Meta.fields, "dataset")


@admin.register(DatasetAuditLog)
class DatasetAuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "administrator", "dataset", "action")
    list_filter = ("action", "created_at")
    search_fields = ("administrator__username", "dataset__file_name", "action")
    readonly_fields = ("dataset", "administrator", "action", "summary", "created_at")
    def has_add_permission(self, request):
        return False
    def has_change_permission(self, request, obj=None):
        return False
    def has_delete_permission(self, request, obj=None):
        return False


admin.site.site_header = "Petaling GIS administration"
admin.site.site_title = "Petaling GIS"
admin.site.index_title = "Green-space data management"
