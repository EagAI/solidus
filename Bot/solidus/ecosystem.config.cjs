// pm2 start ecosystem.config.cjs. Secrets stay in .env, which the bot reads itself.
module.exports = {
  apps: [
    {
      name: 'solidus',
      script: 'src/index.js',
      cwd: __dirname,
      env: {
        NODE_ENV: 'production',
        // Dates typed in commands ("2027-01-15 20:00") mean Lithuanian time.
        TZ: 'Europe/Vilnius',
      },
    },
  ],
};
