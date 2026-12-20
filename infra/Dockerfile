FROM node:24-bookworm-slim AS web
WORKDIR /src/apps/kiosk
COPY apps/kiosk/package*.json ./
RUN npm ci
COPY apps/kiosk/ ./
COPY assets/styles/ /src/assets/styles/
RUN npm run build

FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PRIVATE_DIR=/data HOME=/tmp
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libportaudio2 libgomp1 && rm -rf /var/lib/apt/lists/* && useradd -u 11001 mirror && mkdir /data && chown mirror /data
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY services/ ./services/
COPY assets/ ./assets/
COPY --from=web /src/apps/kiosk/out ./apps/kiosk/out
RUN ln -s /app/apps/kiosk/out /app/apps/kiosk/public
USER mirror
CMD ["python","-m","uvicorn","services.api.main:app","--host","0.0.0.0","--no-access-log"]
