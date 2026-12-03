import path from 'node:path';
import tailwindcss from 'tailwindcss';

export default {plugins:[tailwindcss({
 content:[path.join(import.meta.dirname,'src/**/*.{ts,tsx}'),path.join(import.meta.dirname,'index.html')],
 corePlugins:{preflight:false},
 theme:{extend:{colors:{institution:'#162c47',action:'#1d4ed8',canvas:'#f7f9fc',boundary:'#dce3ec',selected:'#d8e5f7'}}}
})]};
