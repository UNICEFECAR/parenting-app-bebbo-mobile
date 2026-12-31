import { createSlice, PayloadAction } from '@reduxjs/toolkit';
interface NotiDataType {
  notifications: Array<any>;
  growthEnabled: boolean;
  developmentEnabled: boolean;
  vchcEnabled: boolean;
  localNotifications: Array<any>;
  scheduledlocalNotifications: Array<any>;
  localNotificationGenerateType: {
    generateFlag: boolean;
    generateType: string;
    childuuid: string;
  };
}
const initialState: NotiDataType = {
  notifications: [],
  growthEnabled: true,
  developmentEnabled: true,
  vchcEnabled: true,
  localNotifications:[],
  scheduledlocalNotifications:[],
  localNotificationGenerateType: {
    generateFlag: true,
    generateType: 'add',
    childuuid: 'all'
  }
};
export const notificationSlice = createSlice({
  name: 'notificationData',
  initialState,
  reducers: {
    resetAutomaticNotificationHistory: (state) => {
      state.notifications = state.notifications.map(row => ({
        childuuid: row.childuuid, reminderNotis: row.reminderNotis ?? [],
      }));
    },
    removeChildNotificationData: (state, action: PayloadAction<string>) => {
      const removed = new Set(state.localNotifications.filter(row => String(row.key) === action.payload).flatMap(row => row.data.map((item: any) => String(item.notiid))));
      state.notifications = state.notifications.filter(row => String(row.childuuid) !== action.payload);
      state.localNotifications = state.localNotifications.filter(row => String(row.key) !== action.payload);
      state.scheduledlocalNotifications = state.scheduledlocalNotifications.filter(item => !removed.has(String(item.notiid)));
    },
    requestStartupNotificationGeneration: (state) => {
      if (!state.localNotificationGenerateType.generateFlag) {
        state.localNotificationGenerateType = {generateFlag: true, generateType: state.localNotifications.length ? 'onAppStart' : 'add', childuuid: 'all'};
      }
    },
    setAllNotificationData: (
      state,
      action: PayloadAction<any>,
    ):any => {
      state.notifications = (action.payload);
    },
    removeReminderNotifications: (
      state,
      action: PayloadAction<{childUuid: string; reminderUuid: string}>,
    ) => {
      const child = state.notifications.find(item => item.childuuid === action.payload.childUuid);
      if (child?.reminderNotis) {
        child.reminderNotis = child.reminderNotis.filter(
          (item: any) => item.uuid !== action.payload.reminderUuid,
        );
      }
    },
    toggleNotificationFlags: (state: any,
      action: PayloadAction<any>,):any => {
      state[action.payload.key] = action.payload.value;
    },
    setAllLocalNotificationData: (
      state,
      action: PayloadAction<any>,
    ):any => {
      // console.log(JSON.stringify(action.payload),"action.payload localNotifications---");
      state.localNotifications = (action.payload);
    },
    setAllScheduledLocalNotificationData: (
      state,
      action: PayloadAction<any>,
    ):any => {
      // console.log(JSON.stringify(action.payload),"action.payload scheduledlocalNotifications---");
      state.scheduledlocalNotifications = (action.payload);
    },
    setAllLocalNotificationGenerateType:( state:any,
      action: PayloadAction<any>,):any=>{
        console.log(JSON.stringify(action.payload),"action.payload---");
        const pending = state.localNotificationGenerateType;
        const next = action.payload;
        // One pending request represents all unfinished profile changes.
        state.localNotificationGenerateType = next.generateFlag && pending.generateFlag
          ? {...next, generateType: 'add', childuuid:
              pending.childuuid === next.childuuid ? next.childuuid : 'all'}
          : next;
      },
  },
});

export const { resetAutomaticNotificationHistory, removeChildNotificationData, requestStartupNotificationGeneration, setAllNotificationData, removeReminderNotifications, toggleNotificationFlags, setAllLocalNotificationData,setAllLocalNotificationGenerateType, setAllScheduledLocalNotificationData } = notificationSlice.actions;
export default notificationSlice.reducer;
