/* JARVIS AI Studio — native module, same-origin and JARVIS visual system. */
(() => {
  'use strict';
  const $ = (s, root=document) => root.querySelector(s);
  const root = $('#aiStudio');
  const openBtn = $('#btnAIStudio');
  if (!root || !openBtn) return;
  const notebooks = {
    image: 'free-ai-studio.ipynb',
    video: 'video-colab.ipynb',
    coding: 'coding-colab.ipynb',
    voice: 'free-ai-studio.ipynb'
  };
  const groups = {
    image: {label:'Image', icon:'▧', hint:'Describe subject, visual style, lighting, camera and composition.', models:[
      ['Qwen-Image','Open image generation with strong text rendering and editing workflows.','https://huggingface.co/Qwen/Qwen-Image'],
      ['FLUX.1-schnell','Fast text-to-image generation; check the model license for your use case.','https://huggingface.co/black-forest-labs/FLUX.1-schnell'],
      ['Stable Diffusion 3.5 Large','High-quality image generation with a broad workflow ecosystem.','https://huggingface.co/stabilityai/stable-diffusion-3.5-large']
    ]},
    video: {label:'Video', icon:'▶', hint:'Describe scene, subject movement, camera motion, atmosphere and duration.', models:[
      ['Wan 2.2','Open video generation family for text-to-video and image-to-video workflows.','https://huggingface.co/Wan-AI'],
      ['LTX-2.5','Video model family with synchronized audio/video; demanding hardware.','https://github.com/Lightricks/LTX-2'],
      ['HunyuanVideo','Advanced open video generation; substantial GPU memory may be needed.','https://github.com/Tencent-Hunyuan/HunyuanVideo']
    ]},
    coding: {label:'Coding', icon:'⌘', hint:'Describe the repository, expected behavior, constraints and relevant errors.', models:[
      ['Qwen3-Coder','Coding model family for software development and agent workflows.','https://github.com/QwenLM/Qwen3-Coder'],
      ['Devstral','Software-engineering models for repository-level tasks.','https://huggingface.co/mistralai'],
      ['DeepSeek Coder','Open coding models for generation, explanation and debugging.','https://github.com/deepseek-ai']
    ]},
    voice: {label:'Voice', icon:'◖', hint:'For transcription, provide language and output format; for speech, provide text and voice style.', models:[
      ['Whisper','Speech recognition and transcription.','https://github.com/openai/whisper'],
      ['Kokoro','Lightweight open-weight text-to-speech.','https://huggingface.co/hexgrad/Kokoro-82M'],
      ['Piper','Fast local neural text-to-speech engine.','https://github.com/rhasspy/piper']
    ]}
  };
  let active = 'image';
  const prompt = $('#aiPrompt', root), select = $('#aiModel', root), desc = $('#aiModelDescription', root);
  const toast = msg => { const el=$('#aiStudioToast',root); el.textContent=msg; el.classList.add('show'); clearTimeout(toast.t); toast.t=setTimeout(()=>el.classList.remove('show'),2200); };
  function render() {
    const g=groups[active];
    root.querySelectorAll('[data-ai-category]').forEach(b=>{const on=b.dataset.aiCategory===active;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});
    select.innerHTML=g.models.map((m,i)=>'<option value="'+i+'">'+m[0]+'</option>').join('');
    $('#aiPromptHint',root).textContent=g.hint;
    $('#aiLaunchIcon',root).textContent=g.icon;
    $('#aiColab',root).href='https://colab.research.google.com/github/khalil203/Open-Ai-/blob/main/notebooks/'+notebooks[active];
    update();
    const cards=$('#aiModelGrid',root); cards.replaceChildren();
    Object.entries(groups).forEach(([category,data])=>data.models.forEach(m=>{
      const card=document.createElement('article'); card.className='ai-model-card';
      const tag=document.createElement('small');tag.textContent=category.toUpperCase();
      const title=document.createElement('b');title.textContent=m[0];
      const p=document.createElement('p');p.textContent=m[1];
      const a=document.createElement('a');a.href=m[2];a.target='_blank';a.rel='noopener noreferrer';a.textContent='Model details ↗';
      card.append(tag,title,p,a);cards.append(card);
    }));
  }
  function update(){const m=groups[active].models[Number(select.value)||0];desc.textContent=m[1];$('#aiModelDetails',root).href=m[2];}
  root.querySelectorAll('[data-ai-category]').forEach(b=>b.addEventListener('click',()=>{active=b.dataset.aiCategory;render();}));
  select.addEventListener('change',update);
  $('#aiClear',root).addEventListener('click',()=>{prompt.value='';prompt.focus();});
  $('#aiCopy',root).addEventListener('click',async()=>{const v=prompt.value.trim();if(!v)return toast('Write a prompt first.');try{await navigator.clipboard.writeText(v);toast('Prompt copied.')}catch{prompt.select();toast('Select and copy the prompt.')}});
  $('#aiKaggle',root).href='https://www.kaggle.com/code';
  openBtn.addEventListener('click',()=>{document.querySelectorAll('.sheet').forEach(x=>x.classList.remove('open'));document.querySelectorAll('.drawer').forEach(x=>x.classList.remove('open'));root.classList.add('open');});
  $('#aiStudioClose',root).addEventListener('click',()=>root.classList.remove('open'));
  render();
})();