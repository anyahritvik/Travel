# Wanderlog
## Run locally
    pip install -r requirements.txt
    python manage.py migrate
    python manage.py createsuperuser
    python manage.py runserver
## Deploy on Railway
1. Push this folder to GitHub, then New Project > Deploy from GitHub repo.
2. Add a PostgreSQL database to the project (without it, data is lost on redeploy).
3. In the web service's Variables set:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `SECRET_KEY` = a long random string
   - `DJANGO_SUPERUSER_USERNAME` and `DJANGO_SUPERUSER_PASSWORD` = your login
   - `DISCORD_WEBHOOK_URL` = your Discord webhook (optional; a URL saved in the app overrides it)
4. Settings > Networking > Generate Domain, then redeploy.

For a custom domain also set `ALLOWED_HOSTS=yourdomain.com`.
Changing the password variable later does nothing; use `/admin/`.
