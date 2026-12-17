import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getRegistryDriver } from '@/core/drivers/registry';
import { ApiError, handleApiError, requireAdmin } from '@/core/auth/guards';
import { isSetupCompleted } from '@/services/settings';

const testPfsSchema = z.object({
  baseUrl: z.string().trim().min(1),
  apiToken: z.string().trim().min(4)
});

export async function POST(req: Request) {
  try {
    // Allow unauthenticated access ONLY before initial setup is completed
    if (await isSetupCompleted()) {
      await requireAdmin();
    }

    const body = testPfsSchema.parse(await req.json());
    if (
      body.baseUrl !== 'mock://local' &&
      !body.baseUrl.startsWith('https://') &&
      !body.baseUrl.startsWith('http://')
    ) {
      throw new ApiError('PFS Base URL must start with https:// or http://', 400, 'invalid_url');
    }

    const driver = await getRegistryDriver({
      baseUrl: body.baseUrl,
      apiToken: body.apiToken
    });
    const result = await driver.testConnection();
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
