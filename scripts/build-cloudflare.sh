#!/bin/sh
# What Cloudflare Pages runs to publish the app (its "Build command"). Same
# checks as before every deploy: a type error or a bad recipe stops here and the
# last version stays up.
set -e

# Without this the app builds fine but the feedback box quietly disappears.
: "${VITE_FEEDBACK_KITCHEN:?is missing. Add it in Cloudflare, under this project's Settings, Variables and Secrets. The value is KITCHEN_HOUSEHOLD_ID in the GitHub repository's Actions variables.}"

npm run typecheck
npm run validate:recipes
# At the top of its own address, not under /curated-kitchen/ as on GitHub.
BASE_PATH=/ npx vite build
