import { Injectable } from '@nestjs/common';
import { type Actor, AuditService } from '../audit/audit.service.js';
import type { Tx } from '../database/prisma.service.js';
import { type Settings, settingsSchema } from './settings.schema.js';

@Injectable()
export class SettingsService {
  constructor(private readonly audit: AuditService) {}

  /** Read on every use, so an admin's change applies to the next tap without a restart. */
  async load(tx: Tx): Promise<Settings> {
    // Rows left behind by an older or newer version must not stop the gates.
    const rows = (await tx.setting.findMany()).filter((row) => row.key in settingsSchema.shape);
    return settingsSchema.parse(Object.fromEntries(rows.map((row) => [row.key, row.value])));
  }

  /** Replaces all settings. Only values that differ from the defaults are stored. */
  async replace(tx: Tx, settings: Settings, actor: Actor): Promise<Settings> {
    const defaults = settingsSchema.parse({});
    const changed = (Object.keys(defaults) as (keyof Settings)[]).filter(
      (key) => JSON.stringify(settings[key]) !== JSON.stringify(defaults[key]),
    );
    await tx.setting.deleteMany();
    await tx.setting.createMany({ data: changed.map((key) => ({ key, value: settings[key] })) });
    await this.audit.record(tx, {
      action: 'settings.changed',
      actor,
      entityType: 'settings',
      entityId: 'all',
      details: settings,
    });
    return settings;
  }
}
