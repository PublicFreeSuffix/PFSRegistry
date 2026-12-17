import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default defineCloudflareConfig({
  // Default Cloudflare Workers configuration (no R2 incremental cache required for free tier)
});
