from concurrent.futures import ThreadPoolExecutor
import json
def pair(prompts,cfg,api):
    if not isinstance(prompts,list) or len(prompts)!=2 or not all(isinstance(p,str) and 0<len(p)<=18000 for p in prompts):
        raise ValueError('Provide two prompts up to 18,000 characters each.')
    if not all(cfg.get(k) for k in ('openai_key','openai_model','anthropic_key')):
        raise ValueError('Configure both API keys and your OpenAI model ID or use manual mode.')
    def one(i):
        try:
            if i==0:
                body=dict(model=cfg['openai_model'],input=prompts[0],store=False,max_output_tokens=16000)
                d=api('https://api.openai.com/v1/responses',{'Authorization':'Bearer '+cfg['openai_key'],'Content-Type':'application/json'},json.dumps(body).encode())
                if d.get('status')!='completed':raise ValueError()
                text=' '.join(c['text'] for o in d['output'] if o['type']=='message' for c in o['content'] if c['type']=='output_text')
            else:
                body=dict(model='claude-opus-5-6',max_tokens=16000,messages=[dict(role='user',content=prompts[1])])
                d=api('https://api.anthropic.com/v1/messages',{'x-api-key':cfg['anthropic_key'],'anthropic-version':'2023-06-01','Content-Type':'application/json'},json.dumps(body).encode())
                if d.get('stop_reason')=='max_tokens':raise ValueError()
                text=' '.join(c['text'] for c in d['content'] if c['type']=='text')
            if not text.strip():raise ValueError()
            return text,''
        except Exception:
            return '',('OpenAI','Anthropic')[i]+' failed or incomplete. Check model access, key and billing.'
    with ThreadPoolExecutor(2) as pool:
        a,b=pool.map(one,[0,1])
    return dict(answers=[a[0],b[0]],errors=[a[1],b[1]])
