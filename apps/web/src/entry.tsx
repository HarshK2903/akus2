import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router';
import {QueryCache,QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {App} from './app/App.tsx';
import {HttpError} from './lib/api.ts';
import {worthRetrying} from './lib/prefetch.ts';

const client:QueryClient=new QueryClient({
 // An ended session is noticed by whichever page asks first, then the workspace returns to sign-in.
 queryCache:new QueryCache({onError:(error,query)=>{if(error instanceof HttpError&&error.status===401&&query.queryKey[0]!=='/auth/session')void client.invalidateQueries({queryKey:['/auth/session']});}}),
 defaultOptions:{queries:{retry:worthRetrying,retryDelay:attempt=>500*2**attempt,staleTime:15000,gcTime:1800000}}
});
createRoot(document.getElementById('root')!).render(
 <React.StrictMode><QueryClientProvider client={client}><BrowserRouter><App/></BrowserRouter></QueryClientProvider></React.StrictMode>
);
