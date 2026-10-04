import { describe, expect, it } from 'vitest';
import { authOutcome, deviceType, recordedTotal, sessionCsv, sessionDuration, sessionTimestamp } from './session-utils';

describe('Session evidence and export contracts', () => {
  it('keeps quoted and multiline audit evidence intact in CSV', () => {
    expect(sessionCsv(['User', 'Reply'], [['alice"ops', 'NAS said "Reject"\nretry']]))
      .toBe('"User","Reply"\r\n"alice""ops","NAS said ""Reject""\nretry"');
  });
  it('does not classify a challenge as a rejected authentication', () => {
    expect(authOutcome({ reply_category: 'Challenge', is_success: false })).toBe('Challenge');
    expect(authOutcome({ reply_category: 'other', is_success: false })).toBe('Unknown');
  });
  it('degrades unsupported hardware classifications and missing evidence explicitly', () => {
    expect(deviceType('future-device-type')).toBe('unknown');
    expect(sessionDuration(null)).toBe('Not recorded');
    expect(sessionTimestamp('invalid')).toBe('Not recorded');
  });
  it('distinguishes a page with unrecorded durations from a measured zero total', () => {
    expect(recordedTotal([{ duration: null }], 'duration')).toBeNull();
    expect(recordedTotal([{ duration: 0 }], 'duration')).toBe(0);
    expect(recordedTotal([{ duration: 7 }, { duration: null }], 'duration')).toBe(7);
  });
});
