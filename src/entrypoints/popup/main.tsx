import './style.css';
import { createRoot } from 'react-dom/client';
import { PopupApp } from '@/features/popup/components/PopupApp';
import { popupActions } from '@/features/popup/popup-actions';

createRoot(document.getElementById('root')!).render(<PopupApp actions={popupActions} />);
