import { ConfigService } from '@nestjs/config';
import { AppConfigController } from './app-config.js';

describe('AppConfigController', () => {
  it('returns only the public Supabase settings of the configured project', () => {
    const config = new ConfigService({
      SUPABASE_URL: 'https://newprojectnewproject.supabase.co/',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_new',
      SUPABASE_SECRET_KEY: 'sb_secret_never',
    });
    expect(new AppConfigController(config).get()).toEqual({
      supabase_url: 'https://newprojectnewproject.supabase.co',
      supabase_publishable_key: 'sb_publishable_new',
    });
  });
});
