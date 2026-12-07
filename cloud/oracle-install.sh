#!/usr/bin/env bash
# JARVIS cloud worker on an Oracle Cloud Always Free VM (Ubuntu). Run:  curl -fsSL <raw url> | sudo bash -s -- <JARVIS_TOKEN>
set -euo pipefail
TOKEN="${1:?usage: oracle-install.sh <JARVIS_TOKEN>}"
apt-get update -y && apt-get install -y python3-venv python3-pip git curl jq ffmpeg nodejs npm debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update -y && apt-get install -y caddy
id jarvis >/dev/null 2>&1 || useradd -m -s /bin/bash jarvis
install -d -o jarvis /opt/jarvis
curl -fsSL https://raw.githubusercontent.com/khalil203/khalil203/main/cloud/app.py -o /opt/jarvis/app.py
curl -fsSL https://raw.githubusercontent.com/khalil203/khalil203/main/cloud/requirements.txt -o /opt/jarvis/requirements.txt
sudo -u jarvis python3 -m venv /opt/jarvis/venv && sudo -u jarvis /opt/jarvis/venv/bin/pip install -q -r /opt/jarvis/requirements.txt
cat > /etc/systemd/system/jarvis.service <<UNIT
[Unit]
Description=JARVIS cloud worker
After=network.target
[Service]
User=jarvis
WorkingDirectory=/opt/jarvis
Environment=JARVIS_TOKEN=$TOKEN
Environment=JARVIS_STATE=/opt/jarvis/state.json
ExecStart=/opt/jarvis/venv/bin/uvicorn app:app --host 127.0.0.1 --port 7860
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
IP=$(curl -fsS https://api.ipify.org)
echo "${IP//./-}.sslip.io { reverse_proxy 127.0.0.1:7860 }" > /etc/caddy/Caddyfile
iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT && (netfilter-persistent save 2>/dev/null || true)
systemctl daemon-reload && systemctl enable --now jarvis && systemctl restart caddy
echo; echo "JARVIS cloud is ready at: https://${IP//./-}.sslip.io"
echo "Paste that URL into JARVIS > Settings > Cloud computer. Also open ports 80 and 443 in your Oracle VCN security list."
