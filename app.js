import * as pdf from './pdf.min.mjs'
pdf.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
const $=s=>document.querySelector(s), el=(tag,t)=>{const x=document.createElement(tag);if(t!=null)x.textContent=t;return x}, icon=n=>'<i data-lucide="'+n+'"></i>', paper=$('#paper'),stage=$('#stage'),main=$('main'),dlg=$('dialog'),box=$('section'),out=$('output'),range=$('#progress')
const stories=[
['The Quiet Coast','The first thing I noticed about the coast was the silence. I had expected the sea to announce itself long before I saw it, but the road came down through the mountains and there it was, as still as a sheet of blue glass.\n\nA small boat was making its way across the bay. From where I stood, the white sail looked no larger than a folded letter. I watched it disappear behind the headland before I remembered the envelope in my pocket.\n\nMy grandmother had drawn a map on the back. There were no street names, only a crooked line, a well, and a tree with two trunks.'],
['The Map','At the market I showed the map to a man repairing a fishing net. He turned the paper sideways, then upside down. Finally he held it against the light.\n\n“You’ve come the long way,” he said. “She always did like that road.”\n\nBefore I could ask how he knew her, he pointed to a narrow lane between two houses. At the far end I could just make out a pair of green doors.'],
['Beyond the Doors','Behind the green doors was a courtyard full of sunlight. A single trunk rose from a circle of stones and divided at the height of my shoulder.\n\nI sat in the shade and opened the envelope. Inside was a photograph of my grandmother as a girl, sitting exactly where I sat. Her feet barely reached the ground.\n\nOn the back she had written six words. “Now turn around and look up.”'],
['A Window','Above me, in a window cut into the white wall, stood a little wooden boat. I knew the faded stripe of blue along its side. My grandmother had painted it at our kitchen table one rainy afternoon.\n\nI had asked her where it was going. “Home,” she had said, and set it on the sill to dry.\n\nFor the first time in years, I could remember the sound of her voice.'],
['The Return','On the way back I stopped at the well to draw a new map. I added the green doors, the fishing nets and a small square for the window.\n\nThen I folded the paper into a letter for my daughter. I left the road through the mountains exactly as my grandmother had drawn it.\n\nSome journeys are worth taking the long way round.']]
let db,book,doc,img,p=1,count=5,state,txt='',sel,zoom=1,busy=false,serial=0,timer,ctx,sound=localStorage.sound!=='off',prefs=JSON.parse(localStorage.prefs||'{}')
function notify(s,ms=3300){clearTimeout(timer);out.textContent=s;out.hidden=false;timer=setTimeout(()=>out.hidden=true,ms)}
function modal(s){box.replaceChildren();$('#heading b').textContent=s;dlg.showModal()}
function action(s,f){let b=el('button',s);b.onclick=f;box.append(b);return b}
function field(v){let a=el('textarea');a.value=v;a.dir='auto';box.append(a);return a}
function save(){try{localStorage['folio:'+book.id]=JSON.stringify(state);return true}catch{notify('Storage full. Changes may not be saved.');return false}}
function query(method,...args){return new Promise((ok,no)=>{if(!db)return no();let tr=db.transaction('books','readwrite'),req=tr.objectStore('books')[method](...args);tr.oncomplete=()=>ok(req.result);tr.onabort=()=>no(tr.error)})}
if(!prefs.paperVersion){
  if(!prefs.theme||prefs.theme==='light')prefs.theme='Paperwhite'
  prefs.paperVersion=1
}
function theme(){document.body.className=prefs.theme||'Paperwhite';for(let k of ['font','size','spacing'])if(prefs[k])document.body.style.setProperty('--'+k,prefs[k]);localStorage.prefs=JSON.stringify(prefs)}
function audioIcon(){$('#sound').innerHTML=icon(sound?'volume-2':'volume-x');$('#sound').title=sound?'Mute page turns':'Enable page sound';lucide.createIcons()}
$('#sound').onclick=()=>{sound=!sound;localStorage.sound=sound?'on':'off';audioIcon();if(sound)rustle()}
function rustle(){
  if(!sound||!window.AudioContext)return
  ctx??=new AudioContext()
  ctx.resume()
  const rate=ctx.sampleRate, buffer=ctx.createBuffer(1,Math.round(rate*.39),rate)
  const samples=buffer.getChannelData(0)
  let soft=0, low=0
  for(let i=0;i<samples.length;i++){
    const phase=i/(samples.length-1)
    const envelope=Math.sin(Math.PI*phase)**2*(1.2-.55*phase)
    soft+= (1-Math.exp(-2*Math.PI*2100/rate))*(Math.random()*2-1-soft)
    low+= (1-Math.exp(-2*Math.PI*380/rate))*(soft-low)
    samples[i]=.038*(soft-low)*envelope
  }
  const src=ctx.createBufferSource()
  src.buffer=buffer
  src.playbackRate.value=.96+Math.random()*.06
  src.connect(ctx.destination)
  src.start()
}
const demo={id:'sample',name:'The Quiet Coast'}
async function openBook(b){if(busy)return;busy=true;dlg.close();try{let nextDoc,nextImg;if(b.file){if(b.file.type.startsWith('image/'))nextImg=await createImageBitmap(b.file);else{let task=pdf.getDocument({data:await b.file.arrayBuffer(),isEvalSupported:false,standardFontDataUrl:new URL('standard_fonts/',location.href).href});task.onPassword=(fn)=>{let a=prompt('PDF password');if(a===null)task.destroy();else fn(a)};nextDoc=await task.promise}}
doc?.destroy();img?.close();doc=nextDoc;img=nextImg;book=b;count=doc?.numPages||(img?1:stories.length);state=JSON.parse(localStorage['folio:'+b.id]||'null')||{pages:{},marks:[],mode:img?'original':'reader'};localStorage.recent=b.id;zoom=1;$('#title').textContent=b.name;return await render(state.p||1)}catch(e){console.error(e);notify('Unable to open this file. Check its format or password.')}finally{busy=false}}
const upload=$('#upload')
upload.title='Upload PDF to read'
upload.onclick=()=>$('#file').click()
async function importBook(e){
  const input=e.target,f=input.files[0]
  input.value=''
  if(!f||busy)return
  dlg.close()
  const isPDF=input.id==='file'
  if(!f.size)return notify('The selected file is empty.')
  if(isPDF && f.type!=='application/pdf' && !/\.pdf$/i.test(f.name))return notify('Choose a PDF. For images, use Library.')
  const b={file:f,name:f.name.replace(/\.pdf$/i,'')||f.name,id:crypto.randomUUID()}
  upload.disabled=true
  upload.querySelector('span').textContent='Opening…'
  try{
    const opened=await openBook(b)
    if(book!==b||!opened)return
    try{await query('put',b)}
    catch{notify('Open for this session only. Check device storage.');return}
    if(isPDF)notify(txt?'Opened in Reader. Tap PDF view for the original layout.':'Scanned page. Tap Run OCR to extract text.')
  }finally{
    upload.disabled=false
    upload.querySelector('span').textContent='Upload PDF'
  }
}
$('#file').onchange=importBook
$('#imageFile').onchange=importBook
$('#library').onclick=async()=>{modal('My library');action('Upload PDF to read',()=>{dlg.close();$('#file').click()}).className='primary';action('Import image',()=>{dlg.close();$('#imageFile').click()});action('Reading practice · Sample PDF',async()=>openBook({id:'practice',name:'Reading practice',file:await (await fetch('practice.pdf')).blob()}));let items=await query('getAll').catch(()=>[]);for(let b of [...items.reverse(),demo]){let row=el('div');row.style.display='flex';row.append(action(b.name+' · '+(b.file?'Page '+(JSON.parse(localStorage['folio:'+b.id]||'{}').p||1):'Sample'),()=>openBook(b)));if(b.file){let x=action('Delete',async()=>{if(confirm('Delete this book and all its notes?')){await query('delete',b.id);delete localStorage['folio:'+b.id];if(book.id===b.id)openBook(demo);else row.remove()}});x.style.width='auto';row.append(x)}box.append(row)}box.append(el('p','Books and notes stay in this browser. Clearing site data removes them.'))}
function page(){return state.pages[p]??={notes:[],high:[]}}
async function raster(num,width=1800){let pg=doc&&await doc.getPage(num),base=pg?pg.getViewport({scale:1}):img,scale=Math.min(width/base.width,Math.sqrt(11000000/(base.width*base.height)),12000/base.height),c=el('canvas');c.width=Math.ceil(base.width*scale);c.height=Math.ceil(base.height*scale);let g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);if(pg)await pg.render({canvasContext:g,viewport:pg.getViewport({scale})}).promise;else g.drawImage(img,0,0,c.width,c.height);return c}
async function extract(num){if(!book.file)return stories[num-1][1];if(state.pages[num]?.ocr)return state.pages[num].ocr;if(!doc)return '';let {items}=await (await doc.getPage(num)).getTextContent(),s='',y;for(let a of items){if(!a.str)continue;let dy=Math.abs(y-a.transform[5]);if(s&&!/\s$/.test(s)&&!/^\s/.test(a.str)&& (dy>2||a.str.length>1))s+=dy>a.height*1.65?'\n\n':' ';s+=a.str;y=a.transform[5]}return s.trim()}
function draw(){let t=$('#text');if(!t)return;t.replaceChildren();let last=0;for(let h of page().high.slice().sort((a,b)=>a.a-b.a)){if(h.a<last)continue;let m=el('mark',txt.slice(h.a,h.b));m.style.background=h.color;m.onclick=()=>{modal('Highlight');action('Remove highlight',()=>{page().high=page().high.filter(x=>x!==h);save();draw();dlg.close()})};t.append(txt.slice(last,h.a),m);last=h.b}t.append(txt.slice(last))}
async function render(num,preview=false){let id=++serial;stopReading();sel=null;let original=state.mode==='original',nodes=[];try{let content=await extract(num).catch(()=>'');if(original)nodes.push(await raster(num,Math.max(1650,main.clientWidth*zoom*1.7)));else{if(!book.file){let art=el('img');art.id='scene';art.src='coast.svg';art.alt='A sailboat between coastal cliffs at sunset';nodes.push(el('small','CHAPTER '+['ONE','TWO','THREE','FOUR','FIVE'][num-1]),el('h1',stories[num-1][0]),art)}let t=el('div');t.id='text';t.dir='auto';if(!book.file)t.className='demo';nodes.push(t);if(!content){let a=el('button','Run OCR');a.className='primary';a.onclick=ocr;let scan=el('div');scan.className='scanPrompt';scan.append(a,el('span','Extract text to read and highlight.'));nodes.push(scan,await raster(num,1650))}}if(id!==serial)return;p=state.p=num;txt=content;paper.className=original?'original':'';stage.style.width=original&&zoom!==1?'min('+840*zoom+'px, calc(var(--fit) * '+zoom+'))':'';paper.replaceChildren(...nodes);draw();main.style.touchAction=zoom>1?'auto':'pan-y pinch-zoom';main.scrollTo(0,0);requestAnimationFrame(placeEdges);stage.classList.toggle('forward',p<count&&zoom===1)
stage.classList.toggle('backward',p>1&&zoom===1)
range.max=count;range.value=p;$('#counter').textContent='Page '+p+' of '+count;$('#prev').disabled=p===1;$('#next').disabled=p===count;$('#bookmark').classList.toggle('on',state.marks.includes(p));$('#mode').classList.toggle('on',!original);$('#mode span').textContent=original?'Reader':book.file?'PDF view':'Reader';if(!preview)save();return true}catch(e){console.error(e);notify('Page could not be rendered. Try a smaller zoom.');range.value=p}}
// Clip a sheet along the crease, then reflect only the lifted portion.
function foldGeometry(w,h,t,back,top){
  const x0=back?0:w, y0=top?0:h
  const slope=Math.min(.61,w/h*.61)*(1-t)**1.4
  const nx=(back?1:-1)/Math.hypot(1,slope),ny=(top?1:-1)*slope*Math.abs(nx)
  const distance=t*w
  const side=([x,y])=>(x-x0)*nx+(y-y0)*ny-distance
  const corners=[[0,0],[w,0],[w,h],[0,h]]
  const front=[],flap=[]
  corners.forEach((a,i)=>{
    const b=corners[(i+1)%4],u=side(a),v=side(b)
    ;(u>=0?front:flap).push(a)
    if((u>=0)!==(v>=0)){
      const point=a.map((z,j)=>z+(b[j]-z)*u/(u-v))
      front.push(point);flap.push(point)
    }
  })
  return {front,reverse:flap.map(q=>[q[0]-2*nx*side(q),q[1]-2*ny*side(q)]),
    angle:Math.atan2(nx,-ny),stop:distance}
}
function sheet(back,top){
  const rect=paper.getBoundingClientRect(),viewport=main.getBoundingClientRect()
  const w=rect.width,y=Math.max(rect.top,viewport.top),h=Math.min(rect.bottom,viewport.bottom)-y
  const layer=el('div'),front=el('div'),flap=el('div'),shadow=el('div'),copy=paper.cloneNode(true)
  layer.className='curl';layer.setAttribute('aria-hidden','true');copy.removeAttribute('id')
  Object.assign(layer.style,{left:rect.left+'px',top:y+'px',width:w+'px',height:h+'px'})
  copy.style.top=rect.top-y+'px';copy.style.height=rect.height+'px'
  const canvas=paper.querySelector('canvas')
  if(canvas)copy.querySelector('canvas').getContext('2d').drawImage(canvas,0,0)
  front.append(copy);shadow.append(flap);layer.append(front,shadow)
  document.body.append(layer)
  const polygon=pts=>pts.length<3?'inset(100%)':'polygon('+pts.map(([x,y])=>x+'px '+y+'px').join(',')+')'
  return {layer,paint(t){
    const f=foldGeometry(w,h,t,back,top)
    front.style.clipPath=polygon(f.front)
    flap.style.clipPath=polygon(f.reverse)
    const bend=Math.min(54,Math.max(6,w*t*.36))
    flap.style.background='linear-gradient('+f.angle+'rad, #0e100f55 '+f.stop+'px, #ffffff88 '+(f.stop+bend*.43)+'px, transparent '+(f.stop+bend*1.8)+'px, #4031221f),var(--paper)'
    shadow.style.filter='drop-shadow('+(back?-1:1)*Math.min(10,t*55)+'px 5px 10px #16191055)'
    shadow.style.opacity=Math.min(1,30*t,10*(1-t))
  }}
}
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
let activeTurn
function beginTurn(n,top=false){
  if(busy){range.value=p;return}if(!state||n===p||n<1||n>count)return
  const origin=p,offset=main.scrollTop,left=main.scrollLeft
  const leaf=reduced()?null:sheet(n<p,top)
  busy=true;document.body.classList.add('turning')
  const ready=render(n,true).then(()=>{
    if(p===n){range.value=origin;$('#counter').textContent='Page '+origin+' of '+count}
  })
  let pos=0,finished=false
  function paint(v){pos=v;leaf?.paint(v)}
  function glide(end){
    const from=pos,duration=end?Math.max(380,930*(1-from)):260
    if(!leaf)return Promise.resolve()
    return new Promise(done=>{
      const start=performance.now()
      function frame(now){
        const t=Math.min(1,Math.max(0,(now-start)/duration))
        paint(from+(end-from)*(t*t*(3-2*t)))
        if(t<1)requestAnimationFrame(frame);else done()
      }
      requestAnimationFrame(frame)
    })
  }
  const job={paint,async finish(commit){
    if(finished)return
    finished=true
    try{
      if(commit)try{rustle()}catch{}
      await ready
      if(!commit||p!==n){
        await glide(0)
        if(p!==origin)await render(origin)
        main.scrollTo(left,offset)
      }else {save();await glide(1)}
    }finally{
      leaf?.layer.remove();busy=false;activeTurn=null
      document.body.classList.remove('turning');range.value=p;$('#counter').textContent='Page '+p+' of '+count
    }
  }}
  activeTurn=job
  return job
}
function turn(n){return beginTurn(n)?.finish(true)}
function placeEdges(){
  const pageRect=paper.getBoundingClientRect(), visible=main.getBoundingClientRect()
  stage.style.setProperty('--edge-bottom',Math.max(0,pageRect.bottom-visible.bottom+3)+'px')
}
new ResizeObserver(placeEdges).observe(paper)
main.addEventListener('scroll',placeEdges,{passive:true})
window.addEventListener('resize',placeEdges)
let start
for(const direction of [-1,1]){
  const edge=el('div')
  edge.className='edge '+(direction===1?'right':'left')
  edge.title=direction===1?'Drag left or tap for next page':'Drag right or tap for previous page'
  edge.setAttribute('aria-hidden','true')
  stage.append(edge)
  let drag=null
  edge.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||busy||!state||p+direction<1||p+direction>count)return
    e.preventDefault();start=null
    edge.setPointerCapture(e.pointerId)
    const rect=main.getBoundingClientRect()
    drag={x:e.clientX,id:e.pointerId,w:paper.offsetWidth,top:e.clientY<rect.top+rect.height*.45,travel:0}
    if(sound&&window.AudioContext)try{ctx??=new AudioContext();ctx.resume()}catch{}
  }
  edge.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return
    drag.travel=(drag.x-e.clientX)*direction
    if(!drag.job&&drag.travel>4)drag.job=beginTurn(p+direction,drag.top)
    drag.job?.paint(Math.max(.001,Math.min(.62,drag.travel/(drag.w*1.85))))
  }
  edge.onpointerup=edge.onpointercancel=edge.onlostpointercapture=e=>{
    if(!drag||drag.id!==e.pointerId)return
    const d=drag;drag=null
    const done=e.type==='pointerup'
    if(d.job)d.job.finish(done&&d.travel>Math.min(85,d.w*.16))
    else if(done&&Math.abs(d.travel)<7)beginTurn(p+direction,d.top)?.finish(true)
  }
}
window.addEventListener('blur',()=>activeTurn?.finish(false))
document.addEventListener('click',e=>{if(busy){e.preventDefault();e.stopImmediatePropagation()}},true)
$('#prev').onclick=()=>turn(p-1);$('#next').onclick=()=>turn(p+1);range.onchange=()=>turn(+range.value)
$('#counter').onclick=()=>{modal('Go to page');let a=el('input');a.type='number';a.min=1;a.max=count;a.value=p;box.append(a);action('Go',()=>{if(a.value&&a.reportValidity()){dlg.close();turn(+a.value)}})}
document.onkeydown=e=>{if(busy||dlg.open||e.target===range)return;if(e.key==='ArrowRight')turn(p+1);if(e.key==='ArrowLeft')turn(p-1)}
main.addEventListener('touchstart',e=>{if(e.target.closest('.edge')||busy){start=null;return}let t=e.touches[0];start=e.touches.length===1&&zoom<=1?[t.clientX,t.clientY]:null},{passive:true});main.addEventListener('touchend',e=>{if(busy||!start||getSelection().toString())return;let t=e.changedTouches[0],dx=t.clientX-start[0];if(Math.abs(dx)>52&&Math.abs(dx)>Math.abs(t.clientY-start[1])*1.6)turn(p-Math.sign(dx));start=null})
$('#bookmark').onclick=()=>{page();let on=state.marks.includes(p);state.marks=on?state.marks.filter(i=>i!==p):[...state.marks,p];$('#bookmark').classList.toggle('on',!on);if(save())notify(on?'Bookmark removed':'Page bookmarked')}
$('#contents').onclick=()=>{modal('Reading journal');let any=false;for(const i of [...new Set([...Object.keys(state.pages).map(Number),...state.marks])].sort((a,b)=>a-b)){let v=state.pages[i]||{high:[],notes:[]};if(!v.notes.length&&!v.high.length&&!state.marks.includes(+i))continue;any=true;action('Page '+i+(state.marks.includes(+i)?' · Bookmarked':''),()=>{dlg.close();turn(+i)});for(let a of v.notes)box.append(el('div',a));for(let h of v.high)box.append(el('div','“'+h.quote+'”'))}if(!any)box.append(el('p','Your bookmarks, highlights and notes will appear here.'));if(!book.file)stories.forEach(([s],i)=>action((i+1)+' · '+s,()=>{dlg.close();turn(i+1)}))}
$('#appearance').onclick=()=>{modal('Reading settings');for(let [name,k,options] of [['Theme','theme',['Paperwhite','light','warm','night']],['Reader font','font',['Georgia','Arial','Verdana']],['Reader size','size',['18px','20px','22px','24px','28px','32px','38px']],['Line spacing','spacing',['1.5','1.72','2','2.3']]]){let a=el('select');options.forEach(x=>a.add(new Option(x,x)));a.setAttribute('aria-label',name);a.value=prefs[k]||({size:'20px',spacing:'1.72'})[k]||options[0];a.onchange=()=>{prefs[k]=a.value;theme()};box.append(el('label',name),a)}if(book.file)for(let z of [1,1.5,2,3])action('Original · '+z*100+'%',()=>{zoom=z;state.mode='original';dlg.close();render(p)})}
document.onselectionchange=()=>{let s=getSelection(),t=$('#text');if(!t||!s.rangeCount||s.isCollapsed)return;let r=s.getRangeAt(0);if(!t.contains(r.commonAncestorContainer))return;let pre=document.createRange();pre.selectNodeContents(t);pre.setEnd(r.startContainer,r.startOffset);let a=pre.toString().length;sel={a,b:a+r.toString().length,quote:r.toString()}}
paper.addEventListener('pointerdown',()=>sel=null)
function highlight(){if(!txt)return ocr();if(state.mode==='original'){mode();return notify('Select text in Reader, then tap Highlight.')}if(!sel)return notify('Select a passage first, then tap Highlight.');modal('Highlight');box.append(el('div',sel.quote.slice(0,140)));for(let [label,color] of Object.entries({Honey:'#ffe391',Mint:'#a9e6cb',Rose:'#ffc7cf',Sky:'#bcdcff'})){let b=action(label,()=>{page().high=page().high.filter(h=>h.b<=sel.a||h.a>=sel.b);page().high.push({...sel,color});save();sel=null;draw();dlg.close()});b.style.background=color;b.style.color='#192622'}}
function note(){modal('Page '+p+' · Notes');let a=field(sel?'“'+sel.quote+'”\n':'');a.placeholder='Write a note…';action('Save note',()=>{if(a.value.trim()){page().notes.push(a.value);const saved=save();dlg.close();if(saved)notify('Note saved')}}).className='primary';page().notes.forEach((v,i)=>{box.append(el('div',v));action('Delete note',()=>{page().notes.splice(i,1);save();note()})})}
function mode(){if(!book.file)return $('#appearance').click();state.mode=state.mode==='reader'?'original':'reader';zoom=1;render(p)}
function ocr(){if(!book.file)return notify('Open Reading practice in Library to try OCR on a PDF.');modal('Recognize page '+p);box.append(el('p','Choose the printed language. Recognition runs on this device. Review the result before saving.'));for(let [s,l] of [['English','eng'],['Arabic','ara'],['English + Arabic','eng+ara']])action(s,async()=>{let w,token=Symbol();dlg.token=token;box.replaceChildren();let status=el('p','Preparing page…');box.append(status);try{let c=await raster(p,2150);w=await Tesseract.createWorker(l,1,{workerPath:new URL('worker.min.js',location.href).href,workerBlobURL:false,corePath:new URL('tesseract-core-lstm.wasm.js',location.href).href,langPath:new URL('.',location.href).href.slice(0,-1),logger:m=>status.textContent=m.status+' '+Math.round(m.progress*100)+'%'});if(!dlg.open||dlg.token!==token)return;let data=(await w.recognize(c)).data;if(!dlg.open||dlg.token!==token)return;status.textContent='Review recognized text';let a=field(data.text);action('Save and read',()=>{if(!a.value.trim()){status.textContent='No readable text. Enter text or retry with a clearer scan.';return}if(page().high.length&&!confirm('Replacing text clears highlights on this page. Continue?'))return;page().ocr=a.value;page().high=[];state.mode='reader';zoom=1;dlg.close();render(p)})}catch(e){console.error(e);status.textContent='Could not recognize this page. Retry with a clear, upright scan.'}finally{w?.terminate()}})}
dlg.onclose=()=>dlg.token=null
function language(rewrite){let v=sel?.quote||txt;if(!v)return ocr();modal(rewrite?'Paraphrase':'Translate');let a=field(v),ar=/[ء-ي]/.test(v),target=el('select');if(!rewrite){for(let [n,l] of [['Arabic','ar'],['English','en'],['French','fr'],['Spanish','es'],['Hindi','hi']])target.add(new Option(n,l));target.value=ar?'en':'ar';box.append(target)}
let status=el('div');box.append(status)
const api=rewrite?window.Rewriter:window.Translator
if(api)action('Try on this device',async e=>{
  const button=e.currentTarget
  if(!a.value.trim()){status.textContent='Enter a passage first.';return}
  const options=rewrite?{tone:'more-formal'}:{sourceLanguage:/[ء-ي]/.test(a.value)?'ar':'en',targetLanguage:target.value}
  if(!rewrite&&options.sourceLanguage===options.targetLanguage){status.textContent='Choose a different target language.';return}
  button.disabled=true
  let model,controller=new AbortController(),limit=setTimeout(()=>controller.abort(),18000)
  dlg.addEventListener('close',()=>controller.abort(),{once:true})
  try{
    status.textContent='Preparing local model…'

    const signal=controller.signal
    const timeout=new Promise((_,no)=>{signal.onabort=()=>no(Error());if(signal.aborted)no(Error())})
    if(api.availability&&await Promise.race([api.availability(options),timeout])==='unavailable')throw Error()
    model=await Promise.race([api.create({...options,signal}),timeout])
    status.dir='auto'
    status.textContent=await Promise.race([rewrite?model.rewrite(a.value,{signal}):model.translate(a.value,{signal}),timeout])
  }catch{status.textContent='Local model unavailable or still downloading. Retry later or use the external option below.'}
  finally{clearTimeout(limit);model?.destroy?.();button.disabled=false}
})
if(rewrite){
  const url='https://quillbot.com/paraphrasing-tool'
  const openTool=()=>window.open(url,'_blank','noopener,noreferrer')
  status.setAttribute('role','status')
  box.append(el('p','Review the passage, then paste it into QuillBot in the new tab.'))
  let ready=false
  a.oninput=()=>{ready=false;status.textContent=''}
  action('Copy & open QuillBot',()=>{
    if(ready)return openTool()
    if(!a.value.trim()){status.textContent='Enter a passage first.';return}
    a.focus()
    a.select()
    let copied=false
    try{copied=document.execCommand('copy')}catch{}
    if(copied){
      status.textContent='Copied. Paste the passage in QuillBot.'
      openTool()
      return
    }
    const manual=()=>{ready=true;status.textContent='Copy the selected text manually, then tap the same button again to continue.'}
    if(!navigator.clipboard?.writeText)return manual()
    const passage=a.value
    return navigator.clipboard.writeText(passage).then(()=>{
      if(a.value!==passage)return
      ready=true
      status.textContent='Copied. Tap the same button again to continue.'
    },manual)
  }).className='primary'
  return
}
box.append(el('p','Opening Google Translate sends the text above to that service. Use a short passage without private details.'))
action('Open in Google Translate',()=>{
  if(!a.value.trim()){status.textContent='Enter a passage first.';return}
  const url='https://translate.google.com/?sl=auto&tl='+target.value+'&op=translate&text='+encodeURIComponent(a.value)
  if(url.length>7500){status.textContent='Shorten the passage before opening.';return}
  window.open(url,'_blank','noopener,noreferrer')
}).className='primary'
}
let utterance
function stopReading(){
  utterance=null
  window.speechSynthesis?.cancel()
  const b=$('#speech')
  if(b){b.classList.remove('on');b.querySelector('span').textContent='Read aloud'}
}
function speechHelp(v){
  stopReading()
  if(dlg.open)return notify('Voice unavailable. Check your device speech settings.')
  modal('Read aloud')
  box.append(el('p','This browser could not play a voice. Enable an English or Arabic voice in your device’s text-to-speech settings, then retry.'))
  action('Retry',()=>{dlg.close();speak()})
  box.append(el('p','You can also listen with the speaker button in Google Translate. Only send text you are comfortable sharing.'))
  action('Review text for Google Translate',()=>language(false))
}
function speak(){
  if(utterance)return stopReading()
  const v=sel?.quote||txt
  if(!v)return ocr()
  const synth=window.speechSynthesis
  if(!synth||!window.SpeechSynthesisUtterance)return speechHelp(v)
  const parts=v.match(/[\s\S]{1,160}(?:\s|$)|[\s\S]{1,160}/g)||[]
  function next(){
    if(!parts.length)return stopReading()
    const u=utterance=new SpeechSynthesisUtterance(parts.shift())
    const language=/[ء-ي]/.test(u.text)?'ar':'en'
    const voices=synth.getVoices().filter(v=>v.lang.toLowerCase().startsWith(language))
    const preferred=language==='ar'?'ar-SA':'en-GB'
    const voice=voices.find(v=>v.lang===preferred)||voices.find(v=>v.default)||voices[0]
    if(voice)u.voice=voice
    u.lang=voice?.lang||preferred
    u.rate=.94
    u.onend=()=>{if(utterance===u)next()}
    u.onerror=()=>{if(utterance===u)speechHelp(v)}
    try{synth.speak(u)}catch{speechHelp(v)}
  }
  $('#speech').classList.add('on')
  $('#speech span').textContent='Stop'
  next()
}
async function shot(download=true){let filename=book.name+'-'+p+'.png';let c=paper.querySelector('canvas')||await html2canvas(paper,{scale:Math.min(2,Math.sqrt(13000000/(paper.offsetWidth*paper.offsetHeight)),15000/paper.offsetHeight),logging:false});if(download)c.toBlob(b=>{if(!b)return notify('Unable to export this page.');let a=el('a');a.href=URL.createObjectURL(b);a.download=filename;a.click();notify('PNG download requested');setTimeout(()=>URL.revokeObjectURL(a.href),30000)});return c}
function decode(c){try{let s=jsQR(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height)?.data||new ZXing.MultiFormatReader().decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(c)))).getText();modal('Code found');field(s)}catch{modal('No code found');box.append(el('p','Try a closer, well-lit photo of a single barcode or QR code.'));action('Take a photo',()=>$('#photo').click())}}
$('#photo').onchange=async e=>{let f=e.target.files[0];if(!f)return;e.target.value='';let im;try{im=await createImageBitmap(f)}catch{modal('Image unavailable');box.append(el('p','Choose a clear JPEG or PNG photo.'));return}let c=el('canvas'),s=Math.min(1,2200/Math.max(im.width,im.height));c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close();decode(c)}
function scan(){modal('Barcode & QR');action('Scan current page',async()=>{try{const c=book.file?await raster(p,1150):await shot(false);if(dlg.open)decode(c)}catch{modal('Scan unavailable');box.append(el('p','Try a photo of the code instead.'))}});action('Camera or photo',()=>$('#photo').click())}
function search(){if(!txt)return ocr();modal('Find on page');let a=el('input');a.placeholder='Search text';box.append(a);let results=el('div');box.append(results);a.oninput=()=>{results.replaceChildren();let q=a.value.trim().toLowerCase();if(!q)return;let s=txt.toLowerCase(),i=0;while((i=s.indexOf(q,i))!==-1){let r=el('p');r.dir='auto';r.append(txt.slice(Math.max(0,i-32),i),el('mark',txt.slice(i,i+q.length)),txt.slice(i+q.length,i+q.length+40));results.append(r);i+=q.length}if(!results.children.length)results.textContent=txt?'No matches':'Run OCR first.'};a.focus()}
for(let [name,i,f] of [['Reader','book-open',mode],['Find','search',search],['Highlight','highlighter',highlight],['Note','square-pen',note],['Read aloud','audio-lines',speak],['Translate','languages',()=>language(false)],['Paraphrase','wand-sparkles',()=>language(true)],['OCR','scan-text',ocr],['Screenshot','camera',()=>shot().catch(()=>notify('Unable to export this page.'))],['Scan code','scan-barcode',scan]]){let b=el('button');b.innerHTML=icon(i)+'<span>'+name+'</span>';b.onclick=f;if(f===mode)b.id='mode';if(f===speak)b.id='speech';$('nav').append(b)}
theme();audioIcon();let req=indexedDB.open('folia',1);req.onupgradeneeded=()=>req.result.createObjectStore('books',{keyPath:'id'});req.onsuccess=async()=>{db=req.result;await openBook(localStorage.recent==='practice'?{id:'practice',name:'Reading practice',file:await (await fetch('practice.pdf')).blob()}:await query('get',localStorage.recent||'sample').catch(()=>null)||demo)};req.onerror=()=>openBook(demo)
