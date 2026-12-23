import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Live Tab Translator',
    description: 'Live translated captions for the audio playing in your current tab.',
    minimum_chrome_version: '116',
    permissions: ['tabCapture', 'offscreen', 'storage', 'activeTab', 'scripting'],
  },
});
