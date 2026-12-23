import './style.css';
import { createRoot } from 'react-dom/client';
import { OptionsApp } from '@/features/options/components/OptionsApp';
import { testApiKey } from '@/features/translation/test-api-key';

// The options feature can't import translation directly (see CLAUDE.md); the entrypoint wires it in.
createRoot(document.getElementById('root')!).render(<OptionsApp testApiKey={testApiKey} />);
