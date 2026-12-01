// Fills in the canvas methods a test stub does not record, so drawing code that uses gradients, paths or clipping
// still runs against the small recording stubs used in these tests. Methods already on the stub are kept.
const noop=()=>{};
const gradient=()=>({addColorStop:noop});
const DEFAULTS={save:noop,restore:noop,beginPath:noop,closePath:noop,moveTo:noop,lineTo:noop,arc:noop,arcTo:noop,ellipse:noop,rect:noop,roundRect:noop,quadraticCurveTo:noop,bezierCurveTo:noop,fill:noop,stroke:noop,clip:noop,setTransform:noop,translate:noop,scale:noop,drawImage:noop,fillText:noop,createLinearGradient:gradient,createRadialGradient:gradient};
export function withCanvas(c){for(const [name,fn] of Object.entries(DEFAULTS))if(!(name in c))c[name]=fn;if(!('measureText' in c))c.measureText=v=>({width:String(v).length*8});return c;}
