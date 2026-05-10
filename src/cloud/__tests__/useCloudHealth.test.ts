import {aggregate} from '../useCloudHealth';

describe('aggregate', () => {
  it('returns disabled when nothing is configured', () => {
    expect(aggregate(['disabled', 'disabled', 'disabled'])).toBe('disabled');
  });

  it('returns ok when every configured service is ok', () => {
    expect(aggregate(['ok', 'ok', 'disabled'])).toBe('ok');
    expect(aggregate(['ok', 'ok', 'ok'])).toBe('ok');
  });

  it('returns down when any service is down', () => {
    expect(aggregate(['ok', 'down', 'ok'])).toBe('down');
    expect(aggregate(['disabled', 'down', 'disabled'])).toBe('down');
  });

  it('returns unknown when partial state', () => {
    expect(aggregate(['ok', 'unknown', 'disabled'])).toBe('unknown');
  });
});
