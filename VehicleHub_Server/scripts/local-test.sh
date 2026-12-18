#!/bin/zsh
# Runs VehicleHub on this Mac with its own test database (npm run local-test).
# The live database, email, SMS and payment settings in .env are NOT used.
# Vehicle photos still go to your Cloudflare bucket, in a "vehiclehub-test" folder.
set -e
cd "$(dirname "$0")/.."
DB=vehiclehub_test
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"

# Blank every .env setting except photo storage, then set test values
for k in $(grep -oE '^[A-Za-z_0-9]+ *=' .env 2>/dev/null | tr -d '= '); do
  [[ $k == CF_* ]] || export "$k="
done
export DATABASE_URL="postgresql://$(whoami)@127.0.0.1:5432/$DB"
export PORT=5001 NODE_ENV=development CORS_ORIGIN=http://localhost:5173
export JWT_SECRET=local-test-only CF_KEY_PREFIX=vehiclehub-test
export PARTNER_API_KEY=local-test-key-for-this-mac-only-12345
export SELLER_ID_SECRET=local-test-id-secret-for-this-mac-only

psql -h 127.0.0.1 -d postgres -Atc "select 1 from pg_database where datname='$DB'" | grep -q 1 || createdb -h 127.0.0.1 "$DB"
npx prisma db push --skip-generate
npx prisma generate > /dev/null
node scripts/local-test-data.mjs
exec node server.js
