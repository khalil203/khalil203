FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends curl git wget unzip ffmpeg jq ca-certificates nodejs npm \
 && rm -rf /var/lib/apt/lists/* && useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH PIP_BREAK_SYSTEM_PACKAGES=1 NPM_CONFIG_PREFIX=/home/user/.local
WORKDIR /home/user/app
COPY --chown=user requirements.txt app.py ./
RUN pip install --no-cache-dir --user -r requirements.txt
EXPOSE 7860
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-7860}"]
