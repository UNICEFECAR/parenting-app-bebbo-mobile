import {nextFutureReminder} from '../../services/reminderDates';

import { Component } from 'react';
import type RealmType from 'realm';
import type { ObjectSchema, UpdateMode } from 'realm';
import { getDiffinDays } from '../../services/childCRUD';
import { deleteUserRealm, openUserRealm } from '../config/dbConfig';


const deleteRealmFilesBeforeOpen = false;

class UserRealmCommon extends Component {
    public realm?: RealmType | null = null;
    private static instance: UserRealmCommon;

    private constructor(props: any) {
        super(props);
        // this.openRealm();
    }

    static getInstance(): UserRealmCommon {
        if (!UserRealmCommon.instance) {
            UserRealmCommon.instance = new UserRealmCommon(null);
        }
        return UserRealmCommon.instance;
    }

    public async openRealm(): Promise<RealmType | null | undefined> {
        if (this.realm) {
            return this.realm;
        }
        try {
            if (deleteRealmFilesBeforeOpen) {
                await deleteUserRealm();
            }
            this.realm = await openUserRealm();
            return this.realm;
        } catch (error) {
            console.log('Error', 'Error opening user realm: ' + JSON.stringify(error));
            return null;
        }
    }

    public closeRealm(): any {
        if (this.realm) {
            this.realm.close();
            this.realm = null;
        }
    }

    public isRealmClosed(): boolean {
        let rval = true;

        if (this.realm) {
            rval = this.realm.isClosed;
        }

        return rval;
    }
    public async deleteAllAtOnce(): Promise<any> {
        let result: any = '';
        // return new Promise(async (resolve, reject) => {
        try {
            const realm = await this.openRealm();
            if (realm) {
                realm?.write(() => {
                    console.log("write")
                    realm.deleteAll();
                    console.log("write2")
                });
                result = 'success';
                return result;
            }
            else {
                result = 'fail';
                return result;
            }
        } catch (e) {
            return e;
        }
        // });

    }
    public async getObjectLength<Entity>(entitySchema: ObjectSchema): Promise<number> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const objLength = realm?.objects<Entity>(entitySchema.name).length;
                result = objLength;
                return result;
            }
            else {
                result = 0;
                return result;
            }
        } catch  {
            result = 0;
            return result;
        }
        // });
    }

    public async create<Entity>(entitySchema: ObjectSchema, records: Entity[]): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                realm?.write(() => {
                    records.forEach(record => {
                        realm?.create<Entity>(entitySchema.name, record, "modified" as UpdateMode);
                    })
                    result = records;
                });
                return result;
            }
            else {
                result = [];
                return result;
            }
        } catch  {
            result = [];
            return result;
        }
        // });
    }
    public async updatePhotoUri<Entity>(entitySchema: ObjectSchema, photoUri: any, condition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                realm?.write(() => {
                    console.log("write")
                    obj[0].photoUri = photoUri;
                });
                result = 'success';
                return result;
            }
            else {
                result = 'Fail';
                return result;
            }
        } catch  {
            result = 'Fail';
            return result;
        }
        // });
    }
    public async deleteChildReminders<Entity>(entitySchema: ObjectSchema, reminder: any, condition: any, onUncommittedFailure?: () => Promise<void>): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        let committed = false;
        const failed = async (): Promise<void> => {
            try { await onUncommittedFailure?.(); }
            catch { console.warn('Failed reminder deletion intent cleanup deferred'); }
        };
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                realm?.write(() => {
                    console.log("write")
                    if (obj[0].reminders.length > 0) {
                        const updateItemIndex = obj[0]?.reminders?.findIndex((item: any) => {
                            return item.uuid == reminder.uuid
                        });
                        if (updateItemIndex >= 0) {
                            obj[0].reminders.splice(updateItemIndex, 1);
                        }
                    }
                });
                committed = true;
                result = obj[0].reminders
                return result;
            }
            else {
                await failed();
                result = null
                return result;
            }
        } catch  {
            // Realm rolls back a failed write. A failure after a committed write
            // must retain intent, since the appointment may already be removed.
            if (!committed) await failed();
            result = null
            return result;
        }
        // });
    }
    public async updateChildReminders<Entity>(entitySchema: ObjectSchema, reminder: any, condition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                const existing = Array.from(obj[0].reminders);
                // A stale Add screen must not create a second future appointment.
                // Editing an existing/imported record remains supported.
                if (!existing.some((item: any) => item.uuid === reminder.uuid) &&
                    nextFutureReminder(existing, reminder.reminderType)) return [];
                realm?.write(() => {
                    console.log("write")
                    if (obj[0].reminders.length > 0) {
                        const updateItemIndex = obj[0]?.reminders?.findIndex((item: any) => {
                            return item.uuid == reminder.uuid
                        });
                        if (updateItemIndex != -1) {
                            obj[0].reminders[updateItemIndex] = reminder
                        } else {
                            obj[0].reminders.push(reminder);
                        }
                    } else {
                        obj[0].reminders.push(reminder);
                    }
                });
                result = obj[0].reminders;
                return result;
            }
            else {
                result = [];
                return result;
            }
        } catch  {
            result = [];
            return result;
        }
        // });
    }
    public async deleteChildMeasures<Entity>(entitySchema: ObjectSchema, measure: any, condition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                realm?.write(() => {
                    console.log("write")
                    if (obj[0].measures.length > 0) {
                        const updateItemIndex = obj[0]?.measures?.findIndex((item: any) => {
                            return item.uuid == measure.uuid
                        });
                        if (updateItemIndex >= 0) {
                            obj[0].measures.splice(updateItemIndex, 1);
                        }
                    }
                });
                result = obj[0].measures
                return result;
            }
            else {
                result = []
                return result;
            }
        } catch  {
            result = []
            return result;
        }
        // });
    }
    public async updateChildMeasures<Entity>(entitySchema: ObjectSchema, measures: any, condition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                realm?.write(() => {
                    console.log("write")
                    if (obj[0].measures.length > 0) {
                        const updateItemIndex = obj[0]?.measures?.findIndex((item: any) => {
                            return item.uuid == measures.uuid
                        });
                        if (updateItemIndex != -1) {
                            obj[0].measures[updateItemIndex] = measures
                        } else {
                            obj[0]?.measures.push(measures);
                        }
                    } else {
                        obj[0]?.measures.push(measures);
                    }
                });
                result = obj[0].measures
                return result;
            }
            else {
                result = []
                return result;
            }
        } catch  {
            result = []
            return result;
        }
        // });
    }
    public async updateChild<Entity>(entitySchema: ObjectSchema, records: Entity[]): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                realm?.write(() => {
                    records.forEach((record: any) => {
                        record.updatedAt = new Date();
                        realm?.create<Entity>(entitySchema.name, record, "modified" as UpdateMode);
                    })
                    result = records;
                    return result;
                });
                return result;
            }
            else {
                result = [];
                return result;
            }
        } catch  {
            result = [];
            return result;
        }
        // });
    }
    public async updateChildMilestones<Entity>(entitySchema: ObjectSchema, milestoneId: any, condition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                realm?.write(() => {
                    console.log("write")
                    if (obj[0].checkedMilestones.length > 0) {
                        const updateItemIndex = obj[0]?.checkedMilestones?.findIndex((item: any) => {
                            return item == milestoneId
                        });
                        if (updateItemIndex == -1) {
                            obj[0].checkedMilestones?.push(milestoneId);
                        } else {
                            obj[0].checkedMilestones?.splice(updateItemIndex, 1);
                        }
                    } else {
                        obj[0].checkedMilestones?.push(milestoneId);
                    }
                });
                result = 'success';
                return result
            }
            else {
                result = 'else';
                return result
            }
        } catch  {
            result = 'catch';
            return result
        }
        // });
    }
    public async updateFavorites<Entity>(entitySchema: ObjectSchema, favoriteid: any, favoritetype: any, condition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                realm?.write(() => {
                    console.log("write")
                    if (favoritetype == 'advices') {
                        if (obj[0].favoriteadvices.length > 0) {
                            const updateItemIndex = obj[0]?.favoriteadvices?.findIndex((item: any) => {
                                return item == favoriteid
                            });
                            if (updateItemIndex == -1) {
                                obj[0].favoriteadvices.push(favoriteid);
                            } else {
                                obj[0].favoriteadvices.splice(updateItemIndex, 1);
                            }
                        } else {
                            obj[0].favoriteadvices.push(favoriteid);
                        }
                    } else if (favoritetype == 'games') {
                        if (obj[0].favoritegames.length > 0) {
                            const updateItemIndex = obj[0]?.favoritegames?.findIndex((item: any) => {
                                return item == favoriteid
                            });
                            if (updateItemIndex == -1) {
                                obj[0].favoritegames.push(favoriteid);
                            } else {
                                obj[0].favoritegames.splice(updateItemIndex, 1);
                            }
                        } else {
                            obj[0].favoritegames.push(favoriteid);
                        }
                    }

                });
                result = 'success';
                return result
            }
            else {
                result = 'else';
                return result
            }
        } catch  {
            result = 'catch';
            return result
        }
        // });
    }
    public async verifyFavorites(): Promise<string> {
        // Bookmarks are user data. A filtered/partial offline content response
        // cannot establish that an absent CMS ID was deleted. Keep saved IDs;
        // listing screens resolve the currently available content separately.
        // Retain this API for the existing synchronisation caller.
        return 'success';
    }
    public async getData<Entity>(entitySchema: ObjectSchema, requireAvailable = false): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj = realm?.objects<Entity>(entitySchema.name);
                result = obj;
                return result;
            }
            else {
                if (requireAvailable) throw new Error('User database unavailable');
                result = [];
                return result;
            }
        } catch (error) {
            if (requireAvailable) throw error;
            result = [];
            return result;
        }
        // });
    }
    public async getFilteredData<Entity>(entitySchema: ObjectSchema, filterData: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj = realm?.objects<Entity>(entitySchema.name).filtered(filterData);
                result = obj;
                return result;
            }
            else {
                result = [];
                return result;
            }
        } catch  {
            result = [];
            return result;
        }
        // });
    }

    public async delete(Schema: string, record: any, filterCondition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                realm?.write(() => {
                    console.log("write")
                    if (
                        realm.objects(Schema).filtered(filterCondition)
                            .length > 0
                    ) {
                        //let collectionPages = Object.assign([], realm.objects(Schema));
                        realm.delete(
                            realm.objects(Schema).filtered(filterCondition)
                        );
                    }
                    // realm?.delete(realm.objectForPrimaryKey(Schema, record));
                });
                result = 'success';
                return result;
            }
            else {
                result = 'error';
                return result;
            }
        } catch  {
            result = 'error';
            return result;
        }
        // });
    }
    public async deleteAll(entitySchema: ObjectSchema): Promise<void> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const allRecords = realm?.objects(entitySchema.name);

                realm?.write(() => {
                    console.log("write")
                    realm?.delete(allRecords);
                });
                result = 'success';
                return result;
            }
            else {
                result = 'error';
                return result;
            }
        } catch  {
            result = 'error';
            return result;
        }
        // });
    }
    public async deleteBy(entitySchema: ObjectSchema, Condition: any): Promise<void> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const allRecords = realm?.objects(entitySchema.name).filtered(Condition);
                realm?.write(() => {
                    console.log("write11")
                    realm?.delete(allRecords);

                });
                result = 'success';
                return result;
            }
            else {
                result = 'error';
                return result;
            }
        } catch  {
            result = 'error';
            return result;
        }
        // });
    }
    public async deleteNestedMeasures<Entity>(entitySchema: ObjectSchema, param: any, condition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                realm?.write(() => {
                    console.log("write")
                    if (obj[0].measures.length > 0) {
                        obj[0].measures.map((_itemnew: any) => {
                            const updateItemIndex = obj[0]?.measures?.findIndex((item: any, _index: any) => {
                                const measuredays = getDiffinDays(param, item.measurementDate);
                                return measuredays < 0;
                            });
                            if (updateItemIndex >= 0) {
                                obj[0].measures.splice(updateItemIndex, 1);
                            }

                        })
                    }
                });
                result = obj[0].measures;
                return result;
            }
            else {
                result = [];
                return result;
            }
        } catch  {
            result = [];
            return result;
        }
        // });
    }
    public async deleteNestedReminders<Entity>(entitySchema: ObjectSchema, param: any, condition: any): Promise<any> {
        // return new Promise(async (resolve, reject) => {
        let result: any = '';
        try {
            const realm = await this.openRealm();
            if (realm) {
                const obj: any = realm?.objects<Entity>(entitySchema.name).filtered(condition);
                realm?.write(() => {
                    console.log("write")
                    const reminders = obj[0].reminders;
                    // Realm lists are live. Walk backwards so adjacent expired appointments are all removed.
                    for (let index = reminders.length - 1; index >= 0; index--) {
                        const reminder = reminders[index];
                        const appointment = new Date(reminder.reminderDate);
                        const time = new Date(reminder.reminderTime);
                        appointment.setHours(time.getHours(), time.getMinutes());
                        if (appointment.getTime() < param) {
                            reminders.splice(index, 1);
                        }
                    }
                });
                result = obj[0].reminders
                return result;
            }
            else {
                result = []
                return result;
            }
        } catch  {
            result = []
            return result;
        }
        // });
    }

    //a method for convert user realm data to json data
    public async exportUserRealmDataToJson(): Promise<any> {
        const userRealmPath = this.realm?.path;
        if (!userRealmPath) return false;
        const childEntities = this.realm?.objects('ChildEntity');

        // Convert Realm objects to json
        const childData = childEntities?.map((entity: any) => ({
            uuid: entity.uuid,
            childName: entity.childName,
            gender: entity.gender,
            photoUri: entity.photoUri || null,
            createdAt: entity.createdAt.toISOString(),
            updatedAt: entity.updatedAt.toISOString(),
            plannedTermDate: entity.plannedTermDate ? entity.plannedTermDate.toISOString() : null,
            birthDate: entity.birthDate ? entity.birthDate.toISOString() : null,
            babyRating: entity.babyRating || null,
            measures: entity.measures.map((measure: any) => ({
                uuid: measure.uuid,
                isChildMeasured: measure.isChildMeasured,
                weight: measure.weight,
                height: measure.height,
                measurementDate: measure.measurementDate || null,
                titleDateInMonth: measure.titleDateInMonth || null,
                didChildGetVaccines: measure.didChildGetVaccines,
                vaccineIds: measure.vaccineIds || null,
                doctorComment: measure.doctorComment || null,
                measurementPlace: measure.measurementPlace
            })),
            comment: entity.comment || null,
            checkedMilestones: entity.checkedMilestones || [],
            reminders: entity.reminders.map((reminder: any) => ({
                uuid: reminder.uuid,
                reminderType: reminder.reminderType,
                reminderDate: reminder.reminderDate,
                reminderTime: reminder.reminderTime,
                reminderDateDefined: reminder.reminderDateDefined,
                reminderTimeDefined: reminder.reminderTimeDefined
            })),
            measurementPlace: entity.measurementPlace || null,
            isPremature: entity.isPremature || null,
            isExpected: entity.isExpected || null,
            isMigrated: entity.isMigrated || false,
            favoriteadvices: entity.favoriteadvices || [],
            favoritegames: entity.favoritegames || [],
            autoChild: entity.autoChild || 'false',
        }));
        return childData;
    }
}

export const userRealmCommon = UserRealmCommon.getInstance();