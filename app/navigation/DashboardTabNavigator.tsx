import UnmountInactiveScreen from "./UnmountInactiveScreen";
import { FDirRow } from "@components/shared/FlexBoxStyle";
import { BottomBarBg, BottomBarList } from "@components/shared/HomeScreenStyle";
import Icon, { OuterIconLeft, OuterIconRow } from "@components/shared/Icon";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import {
  StackNavigationProp,
  createStackNavigator,
} from "@react-navigation/stack";
import Activities from "@screens/home/bottomTabs/Activities";
import Articles from "@screens/home/bottomTabs/Articles";
import ChildDevelopment from "@screens/home/bottomTabs/ChildDevelopment";
import Home from "@screens/home/bottomTabs/Home";
import Childgrowth from "@screens/home/Childgrowth";
import HealthCheckups from "@screens/home/HealthCheckups";
import Vaccination from "@screens/home/Vaccination";
import { Heading3 } from "@styles/typography";
import React, {useContext, useState} from 'react';
import { useTranslation } from "react-i18next";
import { Modal, Pressable, StyleSheet, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ThemeContext } from "styled-components/native";
import { DashboardBottomTabParamList } from "./types";
const styles = StyleSheet.create({
  bottomtabIconStyle: { alignContent: "center" },
  centeredView: {
    flex: 1,
    justifyContent: "flex-end",
  },
});
export type ToolsRootStackParamList = {
  Tools: { screen: string } | undefined;
};
const DashboardBottomTab =
  createBottomTabNavigator<DashboardBottomTabParamList>();
const secondStack = createStackNavigator<any>();
const SecondaryRoot = (): any => {
  return (
    <UnmountInactiveScreen>
    <secondStack.Navigator initialRouteName="ChildgrowthTab">
      <secondStack.Screen
        name="ChildgrowthTab"
        component={Childgrowth}
        options={{ headerShown: false }}
      />
      <secondStack.Screen
        name="VaccinationTab"
        component={Vaccination}
        options={{ headerShown: false }}
      />
      <secondStack.Screen
        name="HealthCheckupsTab"
        component={HealthCheckups}
        options={{ headerShown: false }}
      />
    </secondStack.Navigator>
    </UnmountInactiveScreen>
  );
};

export default (): any => {
  const insets = useSafeAreaInsets();
  const [modalVisible, setModalVisible] = useState(false);
  const themeContext = useContext(ThemeContext);
  const headerColor = themeContext?.colors.SECONDARY_COLOR;
  const navigation =
    useNavigation<StackNavigationProp<ToolsRootStackParamList>>();
  const { t } = useTranslation();
  return (
    <>
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={(): any => {
          setModalVisible(false);
        }}
        onDismiss={(): any => {
          setModalVisible(false);
        }}
      >
        <Pressable testID="tools-menu-dismiss"
          style={styles.centeredView}
          onPress={(): any => {
            setModalVisible(false);
          }}
        >
          <TouchableOpacity testID="tools-menu-content"
            onPress={(): any => {
              console.log("pressed");
            }}
            activeOpacity={1}
          >
            <BottomBarBg style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
              <Pressable testID="tools-menu-vaccination"
                onPress={(): any => {
                  setModalVisible(false);
                  navigation.navigate("Tools", { screen: "VaccinationTab" });
                }}
              >
                <BottomBarList>
                  <FDirRow>
                    <OuterIconRow>
                      <OuterIconLeft>
                        <Icon name="ic_vaccination" size={24} color="#000" />
                      </OuterIconLeft>
                    </OuterIconRow>
                    <Heading3>{t("tabbarLabel6")}</Heading3>
                  </FDirRow>
                </BottomBarList>
              </Pressable>
              <Pressable testID="tools-menu-health"
                onPress={(): any => {
                  setModalVisible(false);
                  navigation.navigate("Tools", { screen: "HealthCheckupsTab" });
                }}
              >
                <BottomBarList>
                  <FDirRow>
                    <OuterIconRow>
                      <OuterIconLeft>
                        <Icon name="ic_doctor_chk_up" size={24} color="#000" />
                      </OuterIconLeft>
                    </OuterIconRow>

                    <Heading3>{t("tabbarLabel7")}</Heading3>
                  </FDirRow>
                </BottomBarList>
              </Pressable>
              <Pressable testID="tools-menu-growth"
                onPress={(): any => {
                  setModalVisible(false);
                  navigation.navigate("Tools", { screen: "ChildgrowthTab" });
                }}
              >
                <BottomBarList>
                  <FDirRow>
                    <OuterIconRow>
                      <OuterIconLeft>
                        <Icon name="ic_growth" size={24} color="#000" />
                      </OuterIconLeft>
                    </OuterIconRow>
                    <Heading3>{t("tabbarLabel8")}</Heading3>
                  </FDirRow>
                </BottomBarList>
              </Pressable>
            </BottomBarBg>
          </TouchableOpacity>
        </Pressable>
      </Modal>
      {/* <Suspense fallback={null}> */}
      <DashboardBottomTab.Navigator
        backBehavior={"firstRoute"}
        detachInactiveScreens={true}
        screenOptions={{
          tabBarActiveTintColor: headerColor,
          tabBarInactiveTintColor: "#000",
          tabBarActiveBackgroundColor: "#FFF",
          tabBarInactiveBackgroundColor: "#FFF",
          tabBarHideOnKeyboard: true,
          tabBarLabelPosition: "below-icon",
          headerShown: false,
        }}
      >
        <DashboardBottomTab.Screen
          name="Home"
          component={Home}
          options={{
            tabBarButtonTestID: "tab-home",
            tabBarLabel: t("tabbarLabel1"),
            tabBarIcon: ({ color, size }: any): any => (
              <Icon name="ic_sb_home" color={color} size={size} />
            ),
            headerShown: false,
          }}
        />
        <DashboardBottomTab.Screen
          name="Activities"
          component={Activities}
          initialParams={{
            categoryArray: [],
            currentSelectedChildId: 0,
            backClicked: "no",
          }}
          options={{
            tabBarButtonTestID: "tab-activities",
            tabBarLabel: t("tabbarLabel2"),
            tabBarIcon: ({ color, size }: any): any => (
              <Icon name="ic_activities" color={color} size={size} />
            ),
            headerShown: false,
          }}
        />
        <DashboardBottomTab.Screen
          component={SecondaryRoot}
          name="Tools"
          options={{
            tabBarButtonTestID: "tab-tools",
            tabBarLabel: t("tabbarLabel3"),
            tabBarIcon: ({ color, size }: any): any => (
              <Icon
                name="ic_sb_tools"
                color={color}
                size={size}
                style={styles.bottomtabIconStyle}
              />
            ),
            headerShown: false,
          }}
          listeners={(): any => ({
            tabPress: (e: any): any => {
              setModalVisible(true);
              e.preventDefault();
            },
          })}
        />
        <DashboardBottomTab.Screen
          name="Articles"
          component={Articles}
          initialParams={{
            categoryArray: [],
            currentSelectedChildId: 0,
            backClicked: "no",
          }}
          options={{
            tabBarButtonTestID: "tab-articles",
            tabBarLabel: t("tabbarLabel4"),
            // The book glyph is wider than the default square icon container.
            tabBarIconStyle: { width: 36 },
            tabBarIcon: ({ color, size }: any): any => (
              <Icon name="ic_articles" color={color} size={size} />
            ),
            headerShown: false,
          }}
        />
        <DashboardBottomTab.Screen
          name="ChildDevelopment"
          component={ChildDevelopment}
          initialParams={{ currentSelectedChildId: 0 }}
          options={{
            tabBarButtonTestID: "tab-development",
            tabBarLabel: t("tabbarLabel5"),
            tabBarIcon: ({ color, size }: any): any => (
              <Icon name="ic_milestone" color={color} size={size} />
            ),
            headerShown: false,
          }}
        />
      </DashboardBottomTab.Navigator>
      {/* </Suspense> */}
    </>
  );
};
