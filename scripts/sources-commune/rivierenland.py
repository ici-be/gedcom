"""rivierenland : cherche TYPE CHAMP=VALEUR… | enfants ID | infos ID | image ID DEST | acte ID "NOM PRÉNOM" DEST (découpe l'acte seul, 1 250 px de large)
Attention : une recherche à la date J rend aussi les actes de J+1 ; la date exacte est dans `infos` (DateField1).
Les zones (TopX…) sont au double de la taille de l'image servie."""
import json,sys,time,urllib.request
B='https://www.genealogischebronnenrivierenland.be/DesktopModules/ArchiefOnline/Services/'
C='8486a1f4-325f-4a84-8f8d-aed34b9733f7'
def req(u,d=None):
    time.sleep(.8)
    r=urllib.request.Request(B+u,json.dumps(d).encode() if d is not None else None,{'Content-Type':'application/json','User-Agent':'Mozilla/5.0'})
    return urllib.request.urlopen(r,timeout=60).read()
def cherche(t,n=50,**f):
    q=dict(UseFacetting=False,StartRowIndex=0,MaximumRows=n,Filters=[dict(FieldName='type',Value=t)]+[dict(FieldName=k,Value=v) for k,v in f.items()],Facets=[],SortField='score',SortOrder='DESC')
    return json.loads(req('AdvancedSearch.svc/Search',dict(searchRequest=q)))['d']
def enfants(i):
    return [(x['Text'],x['Value']) for x in json.loads(req('Tree.svc/GetChildren',{"node":{"Text":"","Value":str(i),"ExpandMode":3,"Attributes":[{"Key":"aol-guid","Value":C},{"Key":"aol-id","Value":C.upper()+'-'+str(i)},{"Key":"aol-fileId","Value":str(i)},{"Key":"aol-type","Value":"1"}]},"context":{}}))['d']]
def infos(i): return json.loads(req(f'ServiceSSO.svc/LoadFileInfo?collectie={C}&bestand={i}'))['d']
def acte(i,nom,dest,larg=1250):
    """Découpe sur l'image i l'acte indexé sous « nom » (la page entière si la zone manque) ; rend la fiche de l'index."""
    import io
    from PIL import Image
    L=infos(i)['DataModels']; m=next((x for x in L if x['Snippet']==nom),None) or next((x for x in L if nom.split()[0] in (x['Snippet'] or '')),None)
    if not m: return None
    im=Image.open(io.BytesIO(req(f'GetImage.ashx?bestandid={i}&collectieid={C}'))).convert('L'); w,h=im.size
    z=2 if max(x['BotX'] or 0 for x in L)>w*1.05 else 1
    x1,x2=sorted((m['TopX']//z,m['BotX']//z)); y1,y2=sorted((m['TopY']//z,m['BotY']//z))
    if m['HasZone'] and x2-x1>600 and y2-y1>350: im=im.crop((max(0,x1-60),max(0,y1-60),min(w,x2+60),min(h,y2+90)))
    if im.width>larg: im=im.resize((larg,im.height*larg//im.width))
    im.save(dest,quality=80); return m
if __name__=='__main__':
    a=sys.argv
    if a[1]=='cherche':
        d=cherche(a[2],**dict(x.split('=',1) for x in a[3:])); print(d['TotalCount'])
        for e in d['Entities'] or []: print(e.get('IdPath','').split(',')[0][-8:],'|',e.get('BreadCrumb'),'|',e.get('Samenvatting'))
    elif a[1]=='enfants':
        for x in enfants(a[2]): print(*x)
    elif a[1]=='infos':
        for m in infos(a[2])['DataModels']: print(m['Type'],m['DateField1'],{k:v for k,v in m.items() if k.startswith('String') and v},m['TopX'],m['TopY'],m['BotX'],m['BotY'])
    elif a[1]=='image':
        open(a[3],'wb').write(req(f'GetImage.ashx?bestandid={a[2]}&collectieid={C}'))
    elif a[1]=='acte':
        m=acte(a[2],a[3],a[4]); print(m['Snippet'],m['DateField1'],a[4]) if m else print('nom absent de cette image')
