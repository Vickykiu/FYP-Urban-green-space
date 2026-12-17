import django.core.validators
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("greenspaces", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="greenspace",
            name="image_url",
            field=models.URLField(blank=True, max_length=500, validators=[django.core.validators.URLValidator(schemes=["https"])]),
        ),
        migrations.AddField(
            model_name="greenspace",
            name="image_attribution",
            field=models.CharField(blank=True, max_length=250),
        ),
    ]
