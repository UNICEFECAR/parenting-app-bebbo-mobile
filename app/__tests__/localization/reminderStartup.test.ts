/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */
jest.mock('../../../App',()=>({store:{dispatch:jest.fn()}}));
jest.mock('../../instances',()=>({appConfig:{},backupFlavor:'test',AVAILABLE_LANGUAGES:{ROro:{translation:{remindersAlertTitle:'Memento',vcrNoti2:'Programare: {{reminderDateTime}}'}}},localization:[{languages:[{locale:'ROro',luxonLocale:'ro-RO'}]}]}));
jest.mock('react-native-localize',()=>({findBestLanguageTag:()=>({languageTag:'ro-RO'})}));
jest.mock('../../services/LocalNotifications',()=>({__esModule:true,default:{replaceSavedChildReminders:jest.fn().mockResolvedValue(undefined)}}));
jest.mock('@react-native-async-storage/async-storage',()=>{
 let release:()=>void;
 const ready=new Promise<void>(resolve=>{release=resolve;});
 return {__esModule:true,default:{release:()=>release(),getItem:jest.fn(async(key:string)=>{if(key==='APP_LANG')return 'ROro';await ready;return null;}),setItem:jest.fn().mockResolvedValue(undefined)}};
});
import {localizationReady} from '../../localization/initI18next';
import i18n from 'i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LocalNotifications from '../../services/LocalNotifications';
import {restoreSavedReminders} from '../../services/restoreSavedReminders';

test('the startup readiness promise waits for delayed resources before translated reminders are rebuilt',async()=>{
 let finished=false;
 const ready=localizationReady.then(()=>{finished=true;});
 for(let i=0;i<20;i++)await Promise.resolve();
 expect(finished).toBe(false);
 (AsyncStorage as any).release();await ready;
 expect(i18n.isInitialized).toBe(true);
 const time=Date.now()+3600000;
 await restoreSavedReminders([{uuid:'a',reminders:[{uuid:'visit',reminderType:'vaccine',reminderDate:time,reminderTime:time,reminderDateDefined:time-60000,reminderTimeDefined:time-60000}]}],true,(key,values)=>i18n.t(key,values),()=> '15/01',()=> '09:00');
 expect(LocalNotifications.replaceSavedChildReminders).toHaveBeenCalledWith([expect.objectContaining({title:'Memento',body:'Programare: 15/01,09:00'})]);
});
