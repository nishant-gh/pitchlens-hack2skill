module.exports = {
  apps: [
    {
      name: 'gmail-ingestion',
      script: 'service.py',
      interpreter: './venv/bin/python',
      args: '--mode loop --env .env',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        GOOGLE_APPLICATION_CREDENTIALS:
          '/home/ubuntu/repos/pitchlens/team-service-account-key.json',
      },
    },
  ],
};
