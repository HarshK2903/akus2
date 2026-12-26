import {Navigate,Route,Routes} from 'react-router';
import {Public,publicPages} from './Public.tsx';
import {Shell} from './Shell.tsx';
import '../styles/index.css';

export function App(){
  return <Routes>{Object.keys(publicPages).map(path=><Route key={path} path={path} element={<Public/>}/>)}
    <Route path="/" element={<Navigate to="/app/home" replace/>}/><Route path="*" element={<Shell/>}/></Routes>;
}
