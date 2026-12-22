// Pelin tallennustila on yhteinen saman GitHub Pages -alkuperän muiden sivujen kanssa.
function removeGameDrafts(roomId){
 const uuid='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
 const format=new RegExp('^(?:saved/)?('+uuid+')/\\d+/\\d+/'+uuid+'$','i')
 for(const key of Object.keys(sessionStorage)){
  const match=key.match(format)
  if(match&&(!roomId||match[1]===roomId))sessionStorage.removeItem(key)
 }
}
function clearGameStorage(){
 const authKey='sb-'+new URL(projectURL).hostname.split('.')[0]+'-auth-token'
 const keys=['biisipeli.v1','kenen-online-v1','kb-last-active','kb-device','kb-profiles','kb-lastPacks',
  authKey,authKey+'-code-verifier',authKey+'-user']
 for(const key of keys)localStorage.removeItem(key)
 removeGameDrafts()
 if('BroadcastChannel' in window){
  const bus=new BroadcastChannel('biisipeli-delete')
  bus.postMessage('reset')
  bus.close()
 }
}
