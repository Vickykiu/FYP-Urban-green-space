"""Local and production settings for the React / GeoDjango / PostGIS app."""
import os
import tomllib
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"
IS_PRODUCTION = os.environ.get("DJANGO_ENV", "local").lower() == "production"

if IS_PRODUCTION:
    import dj_database_url

    SECRET_KEY = os.environ.get("SECRET_KEY", "")
    if not SECRET_KEY:
        raise ImproperlyConfigured("Set SECRET_KEY in the production environment.")
    DEBUG = False
    railway_domain = os.environ.get("RAILWAY_PUBLIC_DOMAIN", "").strip()
    allowed_hosts = os.environ.get("ALLOWED_HOSTS", "").split(",")
    ALLOWED_HOSTS = [host.strip() for host in allowed_hosts if host.strip()]
    if railway_domain and railway_domain not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(railway_domain)
    if not ALLOWED_HOSTS:
        raise ImproperlyConfigured("Set ALLOWED_HOSTS or generate a Railway public domain.")
    database_url = os.environ.get("DATABASE_URL", "")
    if not database_url:
        raise ImproperlyConfigured("Set DATABASE_URL to the Railway Postgres connection string.")
    DATABASES = {"default": dj_database_url.parse(database_url, conn_max_age=600)}
    DATABASES["default"]["ENGINE"] = "django.contrib.gis.db.backends.postgis"
    local = {"gis": {}}
else:
    LOCAL_FILE = BASE_DIR / "local.toml"
    if not LOCAL_FILE.is_file():
        raise ImproperlyConfigured("Run: python scripts/init_local.py from the project folder.")
    with LOCAL_FILE.open("rb") as config_file:
        local = tomllib.load(config_file)
    SECRET_KEY = local["django"]["secret_key"]
    DEBUG = local["django"].get("debug", True)
    ALLOWED_HOSTS = ["127.0.0.1", "localhost", "[::1]"]

    db = local["database"]
    DATABASES = {"default": {
        "ENGINE": "django.contrib.gis.db.backends.postgis",
        "NAME": db.get("name", "petaling_green_gis"),
        "USER": db.get("user", "petaling_app"),
        "PASSWORD": db.get("password", ""),
        "HOST": db.get("host", "127.0.0.1"),
        "PORT": db.get("port", 5432),
        "OPTIONS": {"connect_timeout": 5},
    }}

# Windows DLL discovery is scoped to this Python process, not the system PATH.
gis = local.get("gis", {})
_dll_handles = []
if os.name == "nt":
    for folder in gis.get("dll_directories", []):
        directory = Path(folder)
        if not directory.is_dir():
            raise ImproperlyConfigured(f"GIS library directory does not exist: {directory}")
        _dll_handles.append(os.add_dll_directory(str(directory)))
        os.environ["PATH"] = str(directory) + os.pathsep + os.environ.get("PATH", "")
for config_key, env_key in (("gdal_data", "GDAL_DATA"), ("proj_data", "PROJ_DATA")):
    if gis.get(config_key):
        os.environ[env_key] = gis[config_key]
if gis.get("gdal_library_path"):
    GDAL_LIBRARY_PATH = gis["gdal_library_path"]
if gis.get("geos_library_path"):
    GEOS_LIBRARY_PATH = gis["geos_library_path"]

INSTALLED_APPS = [
    "django.contrib.admin", "django.contrib.auth", "django.contrib.contenttypes",
    "django.contrib.sessions", "django.contrib.messages", "django.contrib.staticfiles",
    "django.contrib.gis", "accounts", "greenspaces",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    *(["whitenoise.middleware.WhiteNoiseMiddleware"] if IS_PRODUCTION else []),
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
ROOT_URLCONF = "config.urls"
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [BASE_DIR / "templates", *([FRONTEND_DIST] if IS_PRODUCTION else [])], "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"
AUTH_USER_MODEL = "accounts.Administrator"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
LANGUAGE_CODE = "en"
TIME_ZONE = "Asia/Kuala_Lumpur"
USE_I18N = True
USE_TZ = True
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(os.environ.get("MEDIA_ROOT", str(BASE_DIR / "media")))
if IS_PRODUCTION:
    STATICFILES_DIRS = [FRONTEND_DIST]
    STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
    }
FILE_UPLOAD_HANDLERS = [
    "greenspaces.upload_limits.CsvSizeLimitUploadHandler",
    "django.core.files.uploadhandler.MemoryFileUploadHandler",
    "django.core.files.uploadhandler.TemporaryFileUploadHandler",
]
DEFAULT_AUTO_FIELD = "django.db.models.AutoField"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_FAILURE_VIEW = "config.api.csrf_failure"
LOGIN_URL = "/account/login/"
LOGIN_REDIRECT_URL = "/#admin-upload"
AUTHENTICATION_BACKENDS = ["accounts.backends.EmailOrUsernameBackend"]
EMAIL_BACKEND = ("django.core.mail.backends.console.EmailBackend" if DEBUG else
                 os.environ.get("EMAIL_BACKEND", "django.core.mail.backends.smtp.EmailBackend"))
EMAIL_HOST = os.environ.get("EMAIL_HOST", "localhost")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "25"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "false").lower() == "true"
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "Petaling Green GIS <webmaster@localhost>")
# Local Vite proxy requests carry the frontend Origin header.
if IS_PRODUCTION:
    csrf_origins = os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",")
    CSRF_TRUSTED_ORIGINS = [origin.strip() for origin in csrf_origins if origin.strip()]
    if railway_domain:
        origin = f"https://{railway_domain}"
        if origin not in CSRF_TRUSTED_ORIGINS:
            CSRF_TRUSTED_ORIGINS.append(origin)
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 3600
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"
else:
    CSRF_TRUSTED_ORIGINS = [
        "http://127.0.0.1:5173", "http://localhost:5173",
        "http://127.0.0.1:5174", "http://localhost:5174",
    ]
