// Shared with the plain-Node machine-owner CLI; no framework imports.
export const hostedEnvironmentMarkers = [
  "VERCEL",
  "VERCEL_ENV",
  "VERCEL_URL",
  "VERCEL_PROJECT_ID",
  "NETLIFY",
  "NETLIFY_SITE_ID",
  "DEPLOY_PRIME_URL",
  "RENDER",
  "RENDER_SERVICE_ID",
  "FLY_APP_NAME",
  "RAILWAY_ENVIRONMENT_ID",
  "RAILWAY_PROJECT_ID",
  "AWS_LAMBDA_FUNCTION_NAME",
  "AWS_EXECUTION_ENV",
  "K_SERVICE",
  "CLOUD_RUN_JOB",
  "WEBSITE_INSTANCE_ID",
  "CF_PAGES",
  "CF_PAGES_URL",
  "HEROKU_APP_NAME",
  "DYNO",
  "CODESPACES",
  "GITPOD_WORKSPACE_ID",
];
export const cloudStorageCredentials = [
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "BLOB_READ_WRITE_TOKEN",
  "BLOB_STORE_ID",
  "VERCEL_OIDC_TOKEN",
];

/** @param {Record<string, string | undefined>} environment @param {string} name */
const active = (environment, name) => Boolean(environment[name]?.trim());

/** @param {Record<string, string | undefined>} environment */
export function isHostedEnvironment(environment) {
  return hostedEnvironmentMarkers.some((name) => active(environment, name));
}

/** @param {Record<string, string | undefined>} environment @param {string} storageProvider */
export function localEmailRuntimeAllowed(environment, storageProvider) {
  return (
    environment.NODE_ENV === "development" &&
    storageProvider === "local-file-dev" &&
    environment.SAT_DEV_LOCAL_STORAGE !== "0" &&
    !isHostedEnvironment(environment) &&
    !cloudStorageCredentials.some((name) => active(environment, name))
  );
}

/** The standalone reader normally has no NODE_ENV, unlike the dev server.
 * @param {Record<string, string | undefined>} environment
 */
export function localMailReaderAllowed(environment) {
  return (
    (!environment.NODE_ENV || environment.NODE_ENV === "development") &&
    localEmailRuntimeAllowed(
      { ...environment, NODE_ENV: "development" },
      "local-file-dev",
    ) &&
    ![
      "RESEND_API_KEY",
      "SAT_RESET_EMAIL_FROM",
      "SAT_EMAIL_TEST_MODE",
      "SAT_EMAIL_FIXTURE_URL",
    ].some((name) => active(environment, name))
  );
}
