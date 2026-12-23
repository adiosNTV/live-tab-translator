import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { sessionItem } from '@/shared/session';
import { apiKeyItem, settingsItem } from '@/shared/settings';
import type { PopupActions } from '../popup-actions';
import { PopupApp } from './PopupApp';

function mockActions(): PopupActions {
  return { start: vi.fn().mockResolvedValue(undefined), stop: vi.fn().mockResolvedValue(undefined), retarget: vi.fn().mockResolvedValue(undefined), openOptions: vi.fn() };
}

describe('PopupApp', () => {
  beforeEach(() => fakeBrowser.reset());

  it('asks for an API key and disables Start without one', async () => {
    render(<PopupApp actions={mockActions()} />);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('API key'));
    expect(screen.getByRole('button', { name: 'Start on this tab' })).toHaveProperty('disabled', true);
  });

  it('defaults to Vietnamese and starts capture', async () => {
    await apiKeyItem.setValue('key');
    const actions = mockActions();
    render(<PopupApp actions={actions} />);
    const select = (await screen.findByRole('combobox')) as HTMLSelectElement;
    expect(select.value).toBe('vi');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start on this tab' })));
    expect(actions.start).toHaveBeenCalled();
  });

  it('retargets a running session when the language changes and shows the detected language', async () => {
    await apiKeyItem.setValue('key');
    await sessionItem.setValue({ tabId: 1, status: 'listening', detectedLang: 'en', lagMs: 1460 });
    const actions = mockActions();
    render(<PopupApp actions={actions} />);
    expect(await screen.findByText('Listening · heard English · ~1.5 s lag')).toBeTruthy();
    await act(async () => fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ja' } }));
    expect(actions.retarget).toHaveBeenCalledWith('ja');
    expect((await settingsItem.getValue()).targetLang).toBe('ja');
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy();
  });

  it('surfaces start failures', async () => {
    await apiKeyItem.setValue('key');
    const actions = mockActions();
    vi.mocked(actions.start).mockRejectedValue(new Error('Cannot capture a chrome:// page'));
    render(<PopupApp actions={actions} />);
    const start = await screen.findByRole('button', { name: 'Start on this tab' });
    await act(async () => fireEvent.click(start));
    expect(screen.getByText('Cannot capture a chrome:// page')).toBeTruthy();
  });
});
