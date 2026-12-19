import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import { App } from './ui/App';
import './ui/styles.css';

const AnonymousChat = lazy(() => import('./ui/AnonymousChat'));
const chatMode = new URLSearchParams(location.search).get('chat') === '1';
createRoot(document.getElementById('root')!).render(chatMode
  ? <Suspense fallback={<div role="status" style={{padding:24}}>익명 채팅을 준비하는 중…</div>}><AnonymousChat /></Suspense>
  : <App />);
