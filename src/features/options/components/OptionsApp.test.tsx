import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { DEFAULT_STYLE, apiKeyItem, settingsItem } from '@/shared/settings';
import { OptionsApp } from './OptionsApp';

describe('OptionsApp', () => {
  beforeEach(() => fakeBrowser.reset());

  it('saves the key, engine and style only when Save is pressed', async () => {
    render(<OptionsApp testApiKey={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText('Gemini API key'), { target: { value: ' abc ' } });
    fireEvent.click(screen.getByRole('radio', { name: /Context mode/ }));
    fireEvent.change(screen.getByLabelText(/Background opacity/), { target: { value: '80' } });
    expect(await apiKeyItem.getValue()).toBe('');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })));
    expect(await apiKeyItem.getValue()).toBe('abc');
    const saved = await settingsItem.getValue();
    expect(saved.engine).toBe('context');
    expect(saved.style.bgOpacity).toBe(0.8);
    expect(screen.getByRole('button', { name: 'Saved' })).toHaveProperty('disabled', true);
  });

  it('tests the key against the selected engine model and shows the result', async () => {
    const testApiKey = vi.fn().mockResolvedValue({ ok: false, message: 'API key not valid' });
    render(<OptionsApp testApiKey={testApiKey} />);
    fireEvent.change(await screen.findByLabelText('Gemini API key'), { target: { value: 'bad' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Test' })));
    expect(testApiKey).toHaveBeenCalledWith('bad', 'gemini-4-live-translate');
    expect(screen.getByText('✗ API key not valid')).toBeTruthy();
  });

  it('resets the style to the black/white default', async () => {
    await settingsItem.setValue({ ...(await settingsItem.getValue()), style: { ...DEFAULT_STYLE, bgColor: '#ff0000' } });
    render(<OptionsApp testApiKey={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reset to default' }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })));
    expect((await settingsItem.getValue()).style).toEqual(DEFAULT_STYLE);
  });
});
