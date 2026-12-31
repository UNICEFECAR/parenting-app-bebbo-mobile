// import { afterDays, appConfig.beforeDays, appConfig.maxPeriodDays, appConfig.oneMonthDays, appConfig.threeeMonthDays, appConfig.twoMonthDays } from "@assets/translations/appOfflineData/apiConstants";
import { appConfig } from "../instances";
import { DateTime } from "luxon";
import { getCurrentChildAgeInDays, isFutureDate, isFutureDateTime } from './childCRUD';

export const getVCPeriods = (allVaccinePeriods: any): any => {
  const groupToGrowthPeriod = allVaccinePeriods.reduce(function (obj: any, item: any) {
    obj[item.growth_period] = obj[item.growth_period] || [];
    obj[item.growth_period].push({ id: item.id, uuid: item.uuid, title: item.title, pinned_article: item.pinned_article, created_at: item.created_at, updated_at: item.updated_at });
    return obj;
  }, {});
  const groupsForPeriods: any = Object.keys(groupToGrowthPeriod).map(function (key) {
    return { periodID: key, vaccines: groupToGrowthPeriod[key] };
  });

  return groupsForPeriods
}
export const getVCNotis = (allVaccinePeriods: any, allGrowthPeriods: any, child: any): any => {
  if (allVaccinePeriods.length > 0 && allGrowthPeriods.length > 0) {
    const noti: any[] = [];
    const groupsForPeriods = getVCPeriods(allVaccinePeriods);
    groupsForPeriods.forEach((item: any) => {
      const period = allGrowthPeriods.find((gwitem: any) => gwitem.id == Number(item.periodID));
      if (period) {
        item.periodName = period.name;
        item.vaccination_opens = period.vaccination_opens;

      }
    })
    const sortedGroupForPeriod = groupsForPeriods.sort(
      (a: any, b: any) => a.vaccination_opens - b.vaccination_opens,
    );
    sortedGroupForPeriod.map((item: any, index: number) => {
      const vaccination_opens = item.vaccination_opens;
      item.vaccination_opens = vaccination_opens;
      item.vaccination_closes = (index == sortedGroupForPeriod.length - 1) ? appConfig.maxPeriodDays : sortedGroupForPeriod[index + 1].vaccination_opens;
    })
    sortedGroupForPeriod.forEach((item: any) => {
      // console.log(DateTime.fromJSDate(new Date(child.birthDate)).plus({ days: (item?.vaccination_opens) }),"notificationDate")
      noti.push({
        "days_from": item?.vaccination_opens,
        "days_to": item?.vaccination_closes,
        "type": "vc",
        "title": ('vcNoti1'),
        "checkinField": "days_from",
        "notificationDate": DateTime.fromJSDate(new Date(child.birthDate)).plus({ days: (item?.vaccination_opens) }),
        "isRead": false,
        "isDeleted": false,
        "growth_period": Number(item?.periodID),
        "periodName": item?.periodName,
      })
    });
    const sortednoti = noti.sort(
      (a: any, b: any) => new Date(a.notificationDate).getTime() - new Date(b.notificationDate).getTime(),
    );
    // console.log('SortedNoti',sortednoti)
    return sortednoti;
  }
  return [];
}
export const getHCReminderNotis = (allHealthCheckupsData: any, allGrowthPeriods: any, child: any): any => {
  const noti: any[] = [];
  const calendar = allHealthCheckupsData.map((item: any) => ({...item}));
  calendar.map((hcItem: any) => {
    // hcItem.vaccines = getVaccinesForHCPeriod(hcItem.growth_period) // this is to show which vaccines are given / not given in Healthchecks period
    // hcItem.vaccination_opens = getVaccineOpens(hcItem.growth_period).vaccination_opens;
    const item = allGrowthPeriods.find((item: any) => item.id == hcItem.growth_period);
    if (item) {
      hcItem.vaccination_opens = item?.vaccination_opens;
    }
  })
  const allHCData = calendar.sort(
    (a: any, b: any) => a.vaccination_opens - b.vaccination_opens,
  );
  allHCData.forEach((hcItem: any, index: number) => {
    // hcItem.vaccines = getVaccinesForHCPeriod(hcItem.growth_period) // this is to show which vaccines are given / not given in Healthchecks period
    // hcItem.vaccination_opens = getVaccineOpens(hcItem.growth_period).vaccination_opens;
    const item = allGrowthPeriods.find((item: any) => item.id == hcItem.growth_period);
    if (item) {
      noti.push({
        "days_from": item?.vaccination_opens,
        "days_to": (index == allHCData.length - 1) ? appConfig.maxPeriodDays : allHCData[index + 1]?.vaccination_opens,
        "type": "hc",
        "title": ('hcNoti1'),
        "checkinField": "days_from",
        "notificationDate": DateTime.fromJSDate(new Date(child.birthDate)).plus({ days: (item?.vaccination_opens) }),
        "isRead": false,
        "isDeleted": false,
        "growth_period": hcItem.growth_period,
        "periodName": hcItem.title
      })
    }

  });
  return noti;
}
export const isPeriodsMovedAhead = (childAge: any, notiExist: any, child: any, allVaccinePeriods: any, allGrowthPeriods: any, allHealthCheckupsData: any,): any => {
  // console.log(allVaccinePeriods,typeof allVaccinePeriods,"..isPeriodsMovedAheadallVaccinePeriods.length")

  const childAgeInDays = getCurrentChildAgeInDays(
    DateTime.fromJSDate(new Date(child.birthDate)).toMillis(),
  );
  const childAgeObj = [...(childAge ?? [])].sort(
    (a: any, b: any) => a.days_from - b.days_from,
  );
  const vcNotis: any = getVCNotis(allVaccinePeriods, allGrowthPeriods, child).sort(
    (a: any, b: any) => new Date(a.notificationDate).getTime() - new Date(b.notificationDate).getTime(),
  );
  const lastvcperiod = vcNotis.findIndex((item: any) => item.growth_period == notiExist.lastvcperiodid)
  const currentvcperiod = vcNotis.findIndex((item: any) => item.days_from <= childAgeInDays && item.days_to > childAgeInDays)

  const hcNotis: any = getHCReminderNotis(allHealthCheckupsData, allGrowthPeriods, child);
  const lasthcperiod = hcNotis.findIndex((item: any) => item.growth_period == notiExist.lasthcperiodid)
  const currenthcperiod = hcNotis.findIndex((item: any) => item.days_from <= childAgeInDays && item.days_to > childAgeInDays)

  const currentDevelopment = childAgeObj.findIndex((item: any) => String(item.id) === String(child.taxonomyData.prematureTaxonomyId ?? child.taxonomyData.id));
  const lastDevelopment = Math.max(-1, ...(notiExist.gwcdnotis ?? []).filter((item: any) => item.type === 'cd')
    .map((item: any) => childAgeObj.findIndex((period: any) => String(period.id) === String(item.growth_period))));
  const staleDevelopmentLabels = (notiExist.gwcdnotis ?? []).some((item: any) => item.type === 'cd' &&
    childAgeObj.some((period: any) => String(period.id) === String(item.growth_period) && period.name !== item.periodName));
  if (staleDevelopmentLabels || lastDevelopment < currentDevelopment || childAgeObj.findIndex((item: any) => item.id == notiExist.lastgwperiodid) <
    childAgeObj.findIndex((item: any) => item.id == child.taxonomyData.id) || lastvcperiod < currentvcperiod || lasthcperiod < currenthcperiod) {
    return true
  } else {
    return false
  }
}

const IsGrowthMeasuresForPeriodExist = (child: any, daysFrom: any, daysTo: any): any => {
  if (child.measures.length > 0) {

    return child.measures.some((measure: any) => {
      const childMeasureDateInDays = DateTime.fromJSDate(new Date(measure.measurementDate)).diff(DateTime.fromJSDate(new Date(child.birthDate)), "days").days;
      if (daysFrom < childMeasureDateInDays && daysTo > childMeasureDateInDays) {
        return true;
      } else {
        return false;
      }
    });
  }
}
// Child taxonomy selection already determines whether corrected age applies.
// Keep that rule shared by in-app messages and scheduled development alerts.
const developmentBirthDate = (child: any): any => {
  return child?.taxonomyData?.prematureTaxonomyId != null
    ? child.plannedTermDate ?? child.birthDate
    : child.birthDate ?? child.plannedTermDate;
};

export const getCDGWNotisForChild = (childTaxonomyData: any, child: any, prematureTaxonomy: any, childDaysTo: any, childDaysFrom: any, isNewChild: boolean): any => {
  // all notis between item.days_from  and item.days_to of a period
  const noti = [];
  // noti.push(//at the begginning of the period
  //if> 3months then add noti
  //check gap between days_to and days_from
  const childBirthDatePlanned = developmentBirthDate(child);
  const developmentPeriod = prematureTaxonomy ?? childTaxonomyData;
  const activityTaxonomyId = developmentPeriod.id;

  if ((childDaysTo - childDaysFrom) <= appConfig.oneMonthDays) {
    noti.push(
      {
        "days_from": childDaysFrom,
        "days_to": childDaysTo,
        "type": "cd",
        "title": ('cdNoti1'),
        "checkinField": "days_from",
        "notificationDate": DateTime.fromJSDate(new Date(childBirthDatePlanned)).plus({ days: childDaysFrom == 0 ? childDaysFrom + appConfig.afterDays + 1 : childDaysFrom + appConfig.afterDays }),
        "isRead": false,
        "isDeleted": false,
        "periodName": developmentPeriod.name,
        "growth_period": activityTaxonomyId
      },
      {
        "days_from": childDaysFrom,
        "days_to": childDaysTo - appConfig.beforeDays,
        "type": "cd",
        "title": ('cdNoti2'),
        "checkinField": "days_to",
        "notificationDate": DateTime.fromJSDate(new Date(childBirthDatePlanned)).plus({ days: childDaysTo - appConfig.beforeDays }),
        "isRead": false,
        "isDeleted": false,
        "periodName": developmentPeriod.name,
        "growth_period": activityTaxonomyId
      },
    )
  }
  else if ((childDaysTo - childDaysFrom) <= appConfig.threeeMonthDays) {
    noti.push(
      {
        "days_from": childDaysFrom,
        "days_to": childDaysTo,
        "type": "cd",
        "title": ('cdNoti1'),
        "checkinField": "days_from",
        "notificationDate": DateTime.fromJSDate(new Date(childBirthDatePlanned)).plus({ days: childDaysFrom + appConfig.afterDays }),
        "isRead": false,
        "isDeleted": false,
        "periodName": developmentPeriod.name,
        "growth_period": activityTaxonomyId
      })
    const diff = Math.round((childDaysTo - childDaysFrom) / appConfig.oneMonthDays);
    for (let i = 0; i < diff; i++) {
      const notificationDate = DateTime.fromJSDate(new Date(childBirthDatePlanned)).plus({ days: (i == diff - 1) ? childDaysTo - appConfig.beforeDays : childDaysTo < childDaysFrom + (i * appConfig.oneMonthDays) + appConfig.oneMonthDays ? childDaysTo - appConfig.beforeDays : (childDaysFrom + (i * appConfig.oneMonthDays) + appConfig.oneMonthDays - 1) - appConfig.beforeDays, });
      // check difference between today and notification date in days and if greater than or equal to appConfig.oneMonthDays then isDeleted=false
      let numOfDays: any;
      if (isFutureDateTime(notificationDate) == true) {
        numOfDays = 0
      } else {
        numOfDays = (DateTime.now()).diff((notificationDate), 'days').toObject().days
      }
      noti.push(
        {
          "days_from": childDaysFrom + (i * appConfig.oneMonthDays),
          "days_to": (i == diff - 1) ? childDaysTo - appConfig.beforeDays : childDaysTo < childDaysFrom + (i * appConfig.oneMonthDays) + appConfig.oneMonthDays ? childDaysTo - appConfig.beforeDays : (childDaysFrom + (i * appConfig.oneMonthDays) + appConfig.oneMonthDays - 1) - appConfig.beforeDays,
          "type": "cd",
          "title": ('cdNoti2'),
          "checkinField": "days_to",
          "notificationDate": notificationDate,
          "isRead": false,
          "isDeleted": isNewChild == true ? numOfDays < appConfig.oneMonthDays - appConfig.beforeDays ? false : true : false,
          "periodName": developmentPeriod.name,
          "growth_period": activityTaxonomyId
        },
      )
    }
  }
  else {
    noti.push(
      {
        "days_from": childDaysFrom,
        "days_to": childDaysTo,
        "type": "cd",
        "title": ('cdNoti1'),
        "checkinField": "days_from",
        "notificationDate": DateTime.fromJSDate(new Date(childBirthDatePlanned)).plus({ days: childDaysFrom + appConfig.afterDays }),
        "isRead": false,
        "isDeleted": false,
        "periodName": developmentPeriod.name,
        "growth_period": activityTaxonomyId
      })
    const diff = Math.round((childDaysTo - childDaysFrom) / appConfig.twoMonthDays);
    for (let i = 0; i < diff; i++) {
      const notificationDate = DateTime.fromJSDate(new Date(childBirthDatePlanned)).plus({ days: (i == diff - 1) ? childDaysTo - appConfig.beforeDays : childDaysTo < childDaysFrom + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays ? childDaysTo - appConfig.beforeDays : (childDaysFrom + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays - 1) - appConfig.beforeDays, });
      // check difference between today and notification date in days and if greater than or equal to appConfig.twoMonthDays then isDeleted=false
      let numOfDays: any;
      if (isFutureDateTime(notificationDate) == true) {
        numOfDays = 0
      } else {
        numOfDays = (DateTime.now()).diff((notificationDate), 'days').toObject().days
      }
      noti.push(
        {
          "days_from": childDaysFrom + (i * appConfig.twoMonthDays),
          "days_to": (i == diff - 1) ? childDaysTo - appConfig.beforeDays : childDaysTo < childDaysFrom + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays ? childDaysTo - appConfig.beforeDays : (childDaysFrom + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays - 1) - appConfig.beforeDays,
          "type": "cd",
          "title": ('cdNoti2'),
          "checkinField": "days_to",
          "notificationDate": notificationDate,
          "isRead": false,
          "isDeleted": isNewChild == true ? numOfDays < appConfig.twoMonthDays - appConfig.beforeDays ? false : true : false,
          "periodName": developmentPeriod.name,
          "growth_period": activityTaxonomyId
        },
      )
    }
  }

  if ((childTaxonomyData.days_to - childTaxonomyData.days_from) > appConfig.threeeMonthDays) {
    const diff = Math.round((childTaxonomyData.days_to - childTaxonomyData.days_from) / appConfig.twoMonthDays);
    for (let i = 0; i < diff; i++) {
      const notificationDate = DateTime.fromJSDate(new Date(child.birthDate)).plus({ days: (i == diff - 1) ? childTaxonomyData.days_to - 1 : childTaxonomyData.days_to < childTaxonomyData.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays ? childTaxonomyData.days_to - 1 : childTaxonomyData.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays - 2 });
      // check difference between today and notification date in days and if greater than or equal to appConfig.twoMonthDays then isDeleted=false
      const isGrowthDataExist = IsGrowthMeasuresForPeriodExist(child, childTaxonomyData.days_from + (i * appConfig.twoMonthDays), (i == diff - 1) ? childTaxonomyData.days_to - 1 : childTaxonomyData.days_to < childTaxonomyData.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays ? childTaxonomyData.days_to - 1 : childTaxonomyData.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays - 2)
      if (!isGrowthDataExist) {
        let numOfDays2: any;
        if (isFutureDateTime(notificationDate) == true) {
          numOfDays2 = 0
        } else {
          numOfDays2 = (DateTime.now()).diff((notificationDate), 'days').toObject().days
        }
        noti.push(
          {
            "days_from": childTaxonomyData.days_from + (i * appConfig.twoMonthDays),
            "days_to": (i == diff - 1) ? childTaxonomyData.days_to - 1 : childTaxonomyData.days_to < childTaxonomyData.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays ? childTaxonomyData.days_to - 1 : childTaxonomyData.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays - 2,
            "type": "gw",
            "title": ('gwNoti1'),
            "checkinField": "days_from",
            "notificationDate": notificationDate,
            "isRead": false,
            "isDeleted": isNewChild == true ? numOfDays2 < appConfig.twoMonthDays ? false : true : false,
            "periodName": childTaxonomyData.name,
            "growth_period": childTaxonomyData.id,
          },
        )
      }

    }
  } else {
    const isGrowthDataExist = IsGrowthMeasuresForPeriodExist(child, childTaxonomyData.days_from, childTaxonomyData.days_to - 1)
    // if growth measure does not exist in that child age period, noti  should be added
    if (!isGrowthDataExist) {
      noti.push(
        {
          "days_from": childTaxonomyData.days_from,
          "days_to": childTaxonomyData.days_to,
          "type": "gw",
          "title": ('gwNoti1'),
          "checkinField": "days_to",
          "notificationDate": DateTime.fromJSDate(new Date(child.birthDate)).plus({ days: childTaxonomyData.days_to - 1 }),
          "isRead": false,
          "isDeleted": false,
          "periodName": childTaxonomyData.name,
          "growth_period": childTaxonomyData.id,
        })
    }
  }
  return noti;
}
export const getNextChildNotification = (gwperiodid: any, vcperiodid: any, hcperiodid: any, child: any, childAge: any, allHealthCheckupsData: any, allVaccinePeriods: any, allGrowthPeriods: any, growthEnabledFlag: boolean, developmentEnabledFlag: boolean, vchcEnabledFlag: boolean, history?: any): any => {
  const childAgeInDays = getCurrentChildAgeInDays(
    DateTime.fromJSDate(new Date(child.birthDate)).toMillis(),
  );
  const childAgeObj = [...(childAge ?? [])].sort(
    (a: any, b: any) => a.days_from - b.days_from,
  );
  const activityTaxonomyId = child?.taxonomyData?.prematureTaxonomyId || child?.taxonomyData?.id;
  let vcnotis: any[] = [], hcnotis: any[] = [];
  let lastgwperiodid = gwperiodid, lastvcperiodid = vcperiodid, lasthcperiodid = hcperiodid;
  const repairedDevelopment: any[] = (history?.gwcdnotis ?? []).filter((item: any) => item.type === 'cd').map((item: any) => {
    const period = childAgeObj.find((row: any) => String(row.id) === String(item.growth_period));
    return period ? {...item, periodName: period.name} : item;
  });
  let gwcdnotis: any[] = [];
  const lastGrowth = childAgeObj.findIndex((period: any) => String(period.id) === String(gwperiodid));
  const currentGrowth = childAgeObj.findIndex((period: any) => String(period.id) === String(child.taxonomyData.id));
  const currentDevelopment = childAgeObj.findIndex((period: any) => String(period.id) === String(activityTaxonomyId));
  const priorDevelopment = history ? (history.gwcdnotis ?? []).filter((item: any) => item.type === 'cd') : undefined;
  const lastDevelopment = priorDevelopment
    ? Math.max(-1, ...priorDevelopment.map((item: any) => childAgeObj.findIndex((period: any) => String(period.id) === String(item.growth_period))))
    : lastGrowth;
  // A reset development history starts at its current corrected period. Growth
  // and CD otherwise catch up independently, using each missed period's dates.
  const firstDevelopment = lastDevelopment < 0 ? currentDevelopment : lastDevelopment + 1;
  for (let index = firstDevelopment; index >= 0 && index <= currentDevelopment; index++) {
    const period = childAgeObj[index];
    gwcdnotis.push(...getCDGWNotisForChild(period, child, period, period.days_to, period.days_from, false)
      .filter((item: any) => item.type === 'cd'));
  }
  for (let index = lastGrowth + 1; index >= 0 && index <= currentGrowth; index++) {
    const period = childAgeObj[index];
    gwcdnotis.push(...getCDGWNotisForChild(period, child, period, period.days_to, period.days_from, false)
      .filter((item: any) => item.type === 'gw'));
    lastgwperiodid = period.id;
  }

  ///perform computation for hc,vc
  // get all notis between last period id to current running period
  const vcNotis: any = getVCNotis(allVaccinePeriods, allGrowthPeriods, child).sort(
    (a: any, b: any) => new Date(a.notificationDate).getTime() - new Date(b.notificationDate).getTime(),
  );
  const lastvcperiod = vcNotis.findIndex((item: any) => item.growth_period == vcperiodid)
  const currentvcperiod = vcNotis.findIndex((item: any) => item.days_from <= childAgeInDays && item.days_to > childAgeInDays)
  if (currentvcperiod >= 0) {
    vcNotis.forEach((element: any, index: number) => {
      if (index > lastvcperiod && index <= currentvcperiod) {
        lastvcperiodid = element.growth_period;
        vcnotis.push(element);
      }
    });
  }

  const hcNotis: any = getHCReminderNotis(allHealthCheckupsData, allGrowthPeriods, child);
  const lasthcperiod = hcNotis.findIndex((item: any) => item.growth_period == hcperiodid)
  const currenthcperiod = hcNotis.findIndex((item: any) => item.days_from <= childAgeInDays && item.days_to > childAgeInDays)
  if (currenthcperiod >= 0) {
    hcNotis.forEach((element: any, index: number) => {
      if (index > lasthcperiod && index <= currenthcperiod) {
        lasthcperiodid = element.growth_period;
        hcnotis.push(element);
      }
    });
  }
  if (vchcEnabledFlag == false) {
    vcnotis = [...vcnotis].map(item => {
      return { ...item, isDeleted: true };
    })
    hcnotis = [...hcnotis].map(item => {
      return { ...item, isDeleted: true };
    })
  }
  if (growthEnabledFlag == false) {
    gwcdnotis = [...gwcdnotis]?.map((item) => {
      if (item.type == 'gw') {
        return { ...item, isDeleted: true };
      } else {
        return { ...item };
      }
    })
  }
  if (developmentEnabledFlag == false) {
    gwcdnotis = [...gwcdnotis]?.map((item) => {
      if (item.type == 'cd') {
        return { ...item, isDeleted: true };
      } else {
        return { ...item };
      }
    })
  }
  const notis = {
    lastgwperiodid, gwcdnotis: [...repairedDevelopment, ...gwcdnotis],
    lastvcperiodid, vcnotis,
    lasthcperiodid, hcnotis,
  }
  return notis

}
export const getChildNotification = (child: any, childAge: any, allHealthCheckupsData: any, allVaccinePeriods: any, allGrowthPeriods: any, growthEnabledFlag: boolean, developmentEnabledFlag: boolean, vchcEnabledFlag: boolean): any => {
  if (child.birthDate != null && child.birthDate != undefined) {
    const activityTaxonomyId = child?.taxonomyData?.prematureTaxonomyId || child?.taxonomyData?.id;

    const prematurechildgwperiod = childAge.find((item: any) => String(item.id) == String(activityTaxonomyId));
    const childAgeInDays = getCurrentChildAgeInDays(
      DateTime.fromJSDate(new Date(child.birthDate)).toMillis(),
    );

    const childDaysTo = child?.taxonomyData?.prematureTaxonomyId ? prematurechildgwperiod.days_to : child.taxonomyData.days_to;
    const childDaysFrom = child?.taxonomyData?.prematureTaxonomyId ? prematurechildgwperiod.days_from : child.taxonomyData.days_from;

    if (!isFutureDate(child?.birthDate)) {

      const vcNotis: any = getVCNotis(allVaccinePeriods, allGrowthPeriods, child);
      //sort by days_from => find days_from period id to
      let currentvcPeriodNoti = vcNotis.filter((item: any) => item.days_from <= childAgeInDays && item.days_to > childAgeInDays)

      const hcNotis: any = getHCReminderNotis(allHealthCheckupsData, allGrowthPeriods, child);
      let currenthcPeriodNoti = hcNotis.filter((item: any) => item.days_from <= childAgeInDays && item.days_to > childAgeInDays)

      if (vchcEnabledFlag == false) {
        if (currentvcPeriodNoti.length > 0) {
          currentvcPeriodNoti = [...currentvcPeriodNoti].map((item: any) => {
            return { ...item, isDeleted: true };
          })
        }
        if (currenthcPeriodNoti.length > 0) {
          currenthcPeriodNoti = [...currenthcPeriodNoti].map((item: any) => {
            return { ...item, isDeleted: true };
          })
        }
      }

      let currentgwPeriodNoti = getCDGWNotisForChild(child.taxonomyData, child, prematurechildgwperiod, childDaysTo, childDaysFrom, true)
      if (growthEnabledFlag == false) {
        currentgwPeriodNoti = [...currentgwPeriodNoti]?.map((item: any) => {
          if (item.type == 'gw') {
            return { ...item, isDeleted: true };
          } else {
            return { ...item };
          }
        })
      }
      if (developmentEnabledFlag == false) {
        currentgwPeriodNoti = [...currentgwPeriodNoti]?.map((item: any) => {
          if (item.type == 'cd') {
            return { ...item, isDeleted: true };
          } else {
            return { ...item };
          }
        })
      }
      if (currentvcPeriodNoti && currenthcPeriodNoti && currentgwPeriodNoti) {
        const notis = {
          lastgwperiodid: child.taxonomyData.id,
          gwcdnotis: currentgwPeriodNoti,
          lastvcperiodid: currentvcPeriodNoti.length > 0 ? currentvcPeriodNoti[0].growth_period : 0, vcnotis: currentvcPeriodNoti,
          lasthcperiodid: currenthcPeriodNoti.length > 0 ? currenthcPeriodNoti[0].growth_period : 0, hcnotis: currenthcPeriodNoti,
        }
        // show current period's notifications if child was created after birth date (expecting child)
        return notis
      }
    }
    else {
      return {
        // no notifications for expecting child 
      }

    }
  }
}
export {getChildReminderNotifications} from './reminderNotifications';

export const getVaccinesForPeriodCount = (allVaccineData: any, period: string): any => {
  const allvc = allVaccineData.filter((item: any) => item.growth_period == period);
  let vc = ' ';
  const vcArray: any = [];
  allvc.map((item: any, _index: number) => {
    if (item.old_calendar != 1) {
      vcArray.push(item.title);
    }
  })
  if (vcArray && vcArray.length > 0) {
    vc += vcArray.join(", ");
    vc += '.';
  }
  else {
    vc = '';
  }
  return vc;
}

const getVaccinesForPeriod = (allVaccineData: any, period: string): any => {
  const allvc = allVaccineData.filter((item: any) => item.growth_period == period);
  let vc = ' ';
  const vcArray: any = [];
  allvc.map((item: any, _index: number) => {
    if (item.old_calendar != 1) {
      vcArray.push(item.title);
    }
  })

  if (vcArray && vcArray.length > 0) {
    vc += vcArray.join(", ");
    vc += '.';
  }
  else {
    vc = '';
  }
  return vc;
}
const generatenotiId = (localNotifications: any, allNotis: any[]): number => {
  const existing = Array.from(localNotifications ?? []).flatMap((group: any) => group?.data ?? []);
  const used = new Set([...existing, ...allNotis].map((item: any) => String(item?.notiid)));
  const first = Math.floor(10000000 + Math.random() * 90000000);
  let candidate = first;
  while (used.has(String(candidate))) {
    candidate = candidate === 99999999 ? 10000000 : candidate + 1;
    if (candidate === first) throw new Error('Notification identifier space is exhausted');
  }
  return candidate;
};

export const createAllLocalNotificatoins = (child: any, childAge: any, developmentEnabledFlag: boolean, growthEnabledFlag: boolean, vchcEnabledFlag: boolean, t: any, allVaccinePeriods: any, allGrowthPeriods: any, allHealthCheckupsData: any, allVaccineData: any, localNotifications: any): any => {
  const allNotis: any[] = [];

  const correctedTaxonomyId = child?.taxonomyData?.prematureTaxonomyId;
  const childBirthDatePlanned = developmentBirthDate(child);
  const activityTaxonomyId = correctedTaxonomyId ?? child?.taxonomyData?.id;

  const childAgeObj = [...(childAge ?? [])].sort(
    (a: any, b: any) => a.days_from - b.days_from,
  );
  const currentAgeIndex = childAgeObj.findIndex((age: any) => String(age.id) === String(activityTaxonomyId));
  const filteredchildAgeObj = currentAgeIndex < 0 ? [] : childAgeObj.slice(currentAgeIndex);
  // for CD 1st day of period and 5 days before period end
  filteredchildAgeObj.map((agebracket: any) => {

    if ((agebracket.days_to - agebracket.days_from) <= appConfig.oneMonthDays) {
      if (developmentEnabledFlag == true) {
        const notificationDate = DateTime.fromJSDate(new Date(new Date(childBirthDatePlanned).setHours(19, 0, 0, 0))).plus({ days: agebracket.days_from == 0 ? agebracket.days_from + appConfig.afterDays + 1 : agebracket.days_from + appConfig.afterDays });
        if (isFutureDateTime((notificationDate).toJSDate())) {
          const message = t('cdNoti1', {
            childName:
              child.childName != null &&
                child.childName != '' &&
                child.childName != undefined
                ? child.childName
                : '', periodName: agebracket.name
          });
          const currNotiId = generatenotiId(localNotifications, allNotis)
          allNotis.push({ 'type': 'cd', 'notiid': currNotiId, 'notiDate': notificationDate, 'notiMsg': message, 'childUuid': child.uuid });
        }
        const notificationDate2 = DateTime.fromJSDate(new Date(new Date(childBirthDatePlanned).setHours(19, 0, 0, 0))).plus({ days: agebracket.days_to - appConfig.beforeDays });
        if (isFutureDateTime((notificationDate2).toJSDate())) {
          const message2 = t('cdNoti2', {
            childName:
              child.childName != null &&
                child.childName != '' &&
                child.childName != undefined
                ? child.childName
                : '', periodName: agebracket.name
          });
          const currNotiId = generatenotiId(localNotifications, allNotis)
          allNotis.push({ 'type': 'cd', 'notiid': currNotiId, 'notiDate': notificationDate2, 'notiMsg': message2, 'childUuid': child.uuid });
        }
      }
      if (growthEnabledFlag == true) {
        const isGrowthDataExist = IsGrowthMeasuresForPeriodExist(child, agebracket.days_from, agebracket.days_to)
        if (!isGrowthDataExist) {
          const notificationDate3 = DateTime.fromJSDate(new Date(new Date(child.birthDate).setHours(19, 0, 0, 0))).plus({ days: agebracket.days_to - 1 });
          if (isFutureDateTime((notificationDate3).toJSDate())) {
            const message3 = t('gwNoti1', {
              childName:
                child.childName != null &&
                  child.childName != '' &&
                  child.childName != undefined
                  ? child.childName
                  : '', periodName: agebracket.name
            });
            const currNotiId = generatenotiId(localNotifications, allNotis)
            allNotis.push({ 'type': 'gw', 'notiid': currNotiId, 'notiDate': notificationDate3, 'notiMsg': message3, 'childUuid': child.uuid });
          }
        }
      }
    }
    else if ((agebracket.days_to - agebracket.days_from) <= appConfig.threeeMonthDays) {
      if (developmentEnabledFlag == true) {
        const notificationDate = DateTime.fromJSDate(new Date(new Date(childBirthDatePlanned).setHours(19, 0, 0, 0))).plus({ days: agebracket.days_from + appConfig.afterDays });
        if (isFutureDateTime((notificationDate).toJSDate())) {
          const message = t('cdNoti1', {
            childName:
              child.childName != null &&
                child.childName != '' &&
                child.childName != undefined
                ? child.childName
                : '', periodName: agebracket.name
          });
          const currNotiId = generatenotiId(localNotifications, allNotis)
          allNotis.push({ 'type': 'cd', 'notiid': currNotiId, 'notiDate': notificationDate, 'notiMsg': message, 'childUuid': child.uuid });
        }
      }
      //notification for growth
      if (growthEnabledFlag == true) {
        const isGrowthDataExist = IsGrowthMeasuresForPeriodExist(child, agebracket.days_from, agebracket.days_to)
        if (!isGrowthDataExist) {
          const notificationDate3 = DateTime.fromJSDate(new Date(new Date(child.birthDate).setHours(19, 0, 0, 0))).plus({ days: agebracket.days_to - 1 });
          if (isFutureDateTime((notificationDate3).toJSDate())) {
            const message3 = t('gwNoti1', {
              childName:
                child.childName != null &&
                  child.childName != '' &&
                  child.childName != undefined
                  ? child.childName
                  : '', periodName: agebracket.name
            });
            const currNotiId = generatenotiId(localNotifications, allNotis)
            allNotis.push({ 'type': 'gw', 'notiid': currNotiId, 'notiDate': notificationDate3, 'notiMsg': message3, 'childUuid': child.uuid });
          }
        }
      }
      const diff = Math.round((agebracket.days_to - agebracket.days_from) / appConfig.oneMonthDays);
      for (let i = 0; i < diff; i++) {
        if (developmentEnabledFlag == true) {
          const notificationDate2 = DateTime.fromJSDate(new Date(new Date(childBirthDatePlanned).setHours(19, 0, 0, 0))).plus({ days: (i == diff - 1) ? agebracket.days_to - appConfig.beforeDays : agebracket.days_to < agebracket.days_from + (i * appConfig.oneMonthDays) + appConfig.oneMonthDays ? agebracket.days_to - appConfig.beforeDays : (agebracket.days_from + (i * appConfig.oneMonthDays) + appConfig.oneMonthDays - 1) - appConfig.beforeDays, });
          if (isFutureDateTime((notificationDate2).toJSDate())) {
            const message2 = t('cdNoti2', {
              childName:
                child.childName != null &&
                  child.childName != '' &&
                  child.childName != undefined
                  ? child.childName
                  : '', periodName: agebracket.name
            });
            const currNotiId = generatenotiId(localNotifications, allNotis)
            allNotis.push({ 'type': 'cd', 'notiid': currNotiId, 'notiDate': notificationDate2, 'notiMsg': message2, 'childUuid': child.uuid });
          }
        }

      }
    }
    else {
      if (developmentEnabledFlag == true) {
        const notificationDate = DateTime.fromJSDate(new Date(new Date(childBirthDatePlanned).setHours(19, 0, 0, 0))).plus({ days: agebracket.days_from + appConfig.afterDays });
        if (isFutureDateTime((notificationDate).toJSDate())) {
          const message = t('cdNoti1', {
            childName:
              child.childName != null &&
                child.childName != '' &&
                child.childName != undefined
                ? child.childName
                : '', periodName: agebracket.name
          });
          const currNotiId = generatenotiId(localNotifications, allNotis)
          allNotis.push({ 'type': 'cd', 'notiid': currNotiId, 'notiDate': notificationDate, 'notiMsg': message, 'childUuid': child.uuid });
        }
      }
      const diff = Math.round((agebracket.days_to - agebracket.days_from) / appConfig.twoMonthDays);
      for (let i = 0; i < diff; i++) {
        if (developmentEnabledFlag == true) {
          const notificationDate2 = DateTime.fromJSDate(new Date(new Date(childBirthDatePlanned).setHours(19, 0, 0, 0))).plus({ days: (i == diff - 1) ? agebracket.days_to - appConfig.beforeDays : agebracket.days_to < agebracket.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays ? agebracket.days_to - appConfig.beforeDays : (agebracket.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays - 1) - appConfig.beforeDays, });
          if (isFutureDateTime((notificationDate2).toJSDate())) {
            const message2 = t('cdNoti2', {
              childName:
                child.childName != null &&
                  child.childName != '' &&
                  child.childName != undefined
                  ? child.childName
                  : '', periodName: agebracket.name
            });
            const currNotiId = generatenotiId(localNotifications, allNotis)
            allNotis.push({ 'type': 'cd', 'notiid': currNotiId, 'notiDate': notificationDate2, 'notiMsg': message2, 'childUuid': child.uuid });
          }
        }
        //notification for growth
        if (growthEnabledFlag == true) {
          const isGrowthDataExist = IsGrowthMeasuresForPeriodExist(child, agebracket.days_from + (i * appConfig.twoMonthDays), (i == diff - 1) ? agebracket.days_to - 1 : agebracket.days_to < agebracket.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays ? agebracket.days_to - 1 : agebracket.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays - 2)
          if (!isGrowthDataExist) {
            const notificationDate3 = DateTime.fromJSDate(new Date(new Date(child.birthDate).setHours(19, 0, 0, 0))).plus({ days: (i == diff - 1) ? agebracket.days_to - 1 : agebracket.days_to < agebracket.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays ? agebracket.days_to - 1 : agebracket.days_from + (i * appConfig.twoMonthDays) + appConfig.twoMonthDays - 2 });
            if (isFutureDateTime((notificationDate3).toJSDate())) {
              const message3 = t('gwNoti1', {
                childName:
                  child.childName != null &&
                    child.childName != '' &&
                    child.childName != undefined
                    ? child.childName
                    : '', periodName: agebracket.name
              });
              const currNotiId = generatenotiId(localNotifications, allNotis)
              allNotis.push({ 'type': 'gw', 'notiid': currNotiId, 'notiDate': notificationDate3, 'notiMsg': message3, 'childUuid': child.uuid });
            }
          }
        }

      }
    }

  })

  if (vchcEnabledFlag == true) {
    console.log(allVaccinePeriods, typeof allVaccinePeriods, "..createAllLocalNotificatoinsallVaccinePeriods.length")

    const vcNotis: any = getVCNotis(allVaccinePeriods, allGrowthPeriods, child).sort(
      (a: any, b: any) => new Date(a.notificationDate).getTime() - new Date(b.notificationDate).getTime(),
    );

    const hcNotis: any = getHCReminderNotis(allHealthCheckupsData, allGrowthPeriods, child);

    vcNotis.map((vc: any) => {
      const notificationDate4 = DateTime.fromJSDate(new Date(new Date(vc.notificationDate).setHours(19, 0, 0, 0)))
      if (isFutureDateTime((notificationDate4).toJSDate()) && getVaccinesForPeriod(allVaccineData, vc.growth_period) != '' && getVaccinesForPeriod(allVaccineData, vc.growth_period) != null && getVaccinesForPeriod(allVaccineData, vc.growth_period) != undefined) {
        const message4 = t(vc.title, {
          childName:
            child.childName != null &&
              child.childName != '' &&
              child.childName != undefined
              ? child.childName
              : '', periodName: vc.periodName
        }) + getVaccinesForPeriod(allVaccineData, vc.growth_period)
        const currNotiId = generatenotiId(localNotifications, allNotis)
        allNotis.push({ 'type': 'vc', 'notiid': currNotiId, 'notiDate': notificationDate4, 'notiMsg': message4, 'childUuid': child.uuid });
      }
    })

    hcNotis.map((hc: any) => {
      const notificationDate5 = DateTime.fromJSDate(new Date(new Date(hc.notificationDate).setHours(19, 0, 0, 0)))
      if (isFutureDateTime((notificationDate5).toJSDate())) {
        const message5 = t(hc.title, {
          childName:
            child.childName != null &&
              child.childName != '' &&
              child.childName != undefined
              ? child.childName
              : '', periodName: hc.periodName
        })
        const currNotiId = generatenotiId(localNotifications, allNotis)
        allNotis.push({ 'type': 'hc', 'notiid': currNotiId, 'notiDate': notificationDate5, 'notiMsg': message5, 'childUuid': child.uuid });
      }
    })
  }
  return { 'key': child.uuid, 'data': [...allNotis] };
}

