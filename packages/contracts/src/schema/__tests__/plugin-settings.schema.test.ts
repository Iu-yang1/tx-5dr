import { describe, expect, it } from 'vitest';
import { PluginObjectArrayFieldSchema } from '../plugin.schema';
import { WSPluginUserActionResultMessageSchema } from '../websocket.schema';

describe('row settings contract', () => {
  it('preserves legacy fields and accepts new controls', () => {
    expect(PluginObjectArrayFieldSchema.parse({ key: 'name', label: 'Name' }).type).toBe('string');
    for (const type of ['radio', 'multiselect']) {
      expect(PluginObjectArrayFieldSchema.safeParse({ key: 'choice', label: 'Choice', type, options: [{ label: 'A', value: 'a' }], fullWidth: true }).success).toBe(true);
      expect(PluginObjectArrayFieldSchema.safeParse({ key: 'choice', label: 'Choice', type }).success).toBe(false);
    }
    expect(PluginObjectArrayFieldSchema.safeParse({ key: 'test', label: 'Test', type: 'action', actionId: 'test' }).success).toBe(true);
    expect(PluginObjectArrayFieldSchema.safeParse({ key: '__proto__', label: 'Reserved' }).success).toBe(false);
    expect(PluginObjectArrayFieldSchema.safeParse({ key: 'choice', label: 'Choice', type: 'radio', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'a' }] }).success).toBe(false);
  });
  it('preserves request correlation on plugin replies', () => {
    const msg = WSPluginUserActionResultMessageSchema.parse({
      type: 'pluginUserActionResult', timestamp: new Date().toISOString(),
      data: { pluginName: 'test', operatorId: 'op1', actionId: 'test:0', requestId: 'r1', result: { ok: true } },
    });
    expect(msg.data.requestId).toBe('r1');
    expect(msg.data.result).toEqual({ ok: true });
  });
});
