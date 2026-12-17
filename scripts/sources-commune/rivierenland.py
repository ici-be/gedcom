"""rivierenland : cherche TYPE CHAMP=VALEUR… | enfants ID | infos ID | image ID DEST"""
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
