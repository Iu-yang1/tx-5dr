import { describe, expect, it } from 'vitest';
import i18n from '../i18n/index';
import { formatPluginActionFeedback, registerPluginLocales } from './pluginLocales';

describe('plugin action localization', () => {
  it('interpolates data without treating params as translation options', async () => {
    await i18n.changeLanguage('en');
    registerPluginLocales('action-fixture', { en: { completed: 'Connected to {{host}}' } });
    expect(formatPluginActionFeedback({ ok: true, messageKey: 'completed', params: { host: 'example.test', ns: 'settings', lng: 'ja', returnObjects: true } }, 'action-fixture')).toEqual({ ok: true, message: 'Connected to example.test' });
    expect(formatPluginActionFeedback({ ok: true, messageKey: 'settings:plugins.actionFailed' }, 'action-fixture')).toEqual({ ok: true, message: 'Action completed' });
    expect(formatPluginActionFeedback(null, 'action-fixture').ok).toBe(false);
  });
});
