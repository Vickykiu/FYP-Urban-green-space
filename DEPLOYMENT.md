# Staging deployment

The first hosted target is a Railway `staging` environment. One web service builds the React frontend, runs Django/GeoDjango, and serves the app from one HTTPS origin. A separate Railway PostgreSQL service provides PostGIS. Railway's Postgres image includes PostGIS, and its build environment supports installing the native GDAL/GEOS/PROJ packages required by GeoDjango.

Staging uses Django's secure production settings (`DJANGO_ENV=production`) but must have its own database, media volume, credentials, and test administrator. Never point it at a future production database or reuse production secrets.

## Create the Railway project

1. Create a Railway project and connect the GitHub repository `Vickykiu/FYP-Urban-green-space`.
2. Create an environment named `staging` and connect the `main` branch for automatic deploys.
3. Add a new PostgreSQL service in the `staging` environment. Do not reuse any production database. In its Extensions panel, enable `postgis` before the first app deploy.
4. Add the GitHub repository as a web service from its repository root. Keep the root directory `/`; `railway.json` defines the build, migration, health check, and start commands.
5. Add these web-service variables. Replace `Postgres` in the reference with the exact name of the Railway database service if it differs.

   | Variable | Value |
   | --- | --- |
   | `DJANGO_ENV` | `production` |
   | `SECRET_KEY` | Generate a new secret in Railway; never commit it |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
   | `ALLOWED_HOSTS` | `${{RAILWAY_PUBLIC_DOMAIN}}` |
   | `CSRF_TRUSTED_ORIGINS` | `https://${{RAILWAY_PUBLIC_DOMAIN}}` |
   | `MEDIA_ROOT` | `/data/media` |
   | `RAILPACK_BUILD_APT_PACKAGES` | `gdal-bin libgdal-dev libgeos-dev libproj-dev` |
   | `RAILPACK_DEPLOY_APT_PACKAGES` | `gdal-bin libgdal-dev libgeos-dev libproj-dev` |

6. Attach a persistent Railway volume to the web service at `/data`. CSV uploads awaiting review are kept under `MEDIA_ROOT`; without this volume, those staged files can disappear when Railway replaces a deployment.
7. Generate the web service's public domain. Railway supplies it as `RAILWAY_PUBLIC_DOMAIN`; Django uses it for allowed hosts and trusted CSRF origins.
8. Deploy. The pre-deploy command applies migrations and seeds only the Petaling district boundary and prototype categories. It does not add sample parks or administrator accounts.
9. After the first successful deploy, create a staging administrator account from Railway's service shell. Use a separate password from any future production account:

   ```sh
   python backend/manage.py createsuperuser
   ```

10. Configure the `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, and `DEFAULT_FROM_EMAIL` secrets if administrator password reset emails are required.

Railway can report deployment status to GitHub. The repository's **staging** deployment appears after the Railway service is connected to GitHub and its first staging deployment succeeds. [Railway's GitHub deployment integration](https://docs.railway.com/cli/deploying) · [GitHub deployment environments](https://docs.github.com/en/actions/concepts/workflows-and-actions/deployment-environments)

## Staging cost and data notes

Railway's Free plan can be used to try staging without a credit card, but services sleep when idle and may take time to wake. Review the current [Railway Free plan limits](https://docs.railway.com/pricing/free-plan). A later always-on production service requires a paid plan; check [current Railway pricing](https://docs.railway.com/pricing) before enabling billing.

The staging deployment starts with reference data only. Use test CSVs and test accounts here. The administrator must upload, validate, and confirm the approved green-space CSV in the separate production environment later. Configure regular database backups before treating any hosted instance as authoritative.
