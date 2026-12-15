import {accessibilityLabel} from '../components/shared/accessibilityLabels';
import {htmlTextAlign, appLayoutDirection, htmlListRenderers} from "../localization/layoutDirection";
import FocusAwareStatusBar from "@components/FocusAwareStatusBar";
import { ChildAddTop } from "@components/shared/ChildSetupStyle";
import Icon from "@components/shared/Icon";
import OnboardingContainer from "@components/shared/OnboardingContainer";
import OnboardingHeading from "@components/shared/OnboardingHeading";
import iframe from "@native-html/iframe-plugin";
import { RootStackParamList } from "@navigation/types";
import { useFocusEffect } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { Heading1w, ShiftFromTop5 } from "@styles/typography";
import React, { useContext } from "react";
import { useTranslation } from "react-i18next";
import {
  BackHandler,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import HTML from "react-native-render-html";
import WebView from "react-native-webview";
import { ThemeContext } from "styled-components/native";
import { useAppSelector } from "../../App";
import { addSpaceToHtml } from "../services/Utils";
import { bgcolorWhite2, primaryColor } from "@styles/style";
type PrivacyPolicyNavigationProp = StackNavigationProp<
  RootStackParamList,
  "ChildSetup"
>;
type Props = {
  navigation: PrivacyPolicyNavigationProp;
};
const styles = StyleSheet.create({
  containerView: {
    backgroundColor: primaryColor,
    flex: 1,
  },
  htmlStyle: {
    color: bgcolorWhite2,
    fontSize: 16,
  },
  scrollViewStyle: {
    padding: 0,
    paddingRight: 10
  },
});
const PrivacyPolicy = ({ navigation }: Props): any => {
  const { t } = useTranslation();
  const privacydata = useAppSelector(
    (state: any) => state.utilsData.privacypolicy.body
  );
  const { width } = useWindowDimensions();
  useFocusEffect(
    React.useCallback(() => {
      const backAction = (): any => {
        navigation.goBack();
        return true;
      };
      const backHandler = BackHandler.addEventListener(
        "hardwareBackPress",
        backAction
      );
      navigation.addListener("gestureEnd", backAction);

      return (): any => {
        navigation.removeListener("gestureEnd", backAction);
        backHandler.remove();
      };
    }, [navigation])
  );
  const themeContext = useContext(ThemeContext);
  const headerColor = themeContext?.colors.PRIMARY_COLOR;
  return (
    <>
      <View style={styles.containerView}>
        <FocusAwareStatusBar animated={true} backgroundColor={headerColor} />
        <OnboardingContainer style={styles.containerView}>
          <OnboardingHeading>
            <ChildAddTop>
              <Heading1w style={{ color: "#fff",maxWidth:'90%' }}>
                {t("tNcprivacyPolicyTitle")}
              </Heading1w>
              <ShiftFromTop5>
                <Pressable accessibilityLabel={accessibilityLabel(t, 'a11yBack')} accessibilityRole="button" testID="privacy-back"
                  onPress={(): any => {
                    navigation.goBack();
                  }}
                >
                  <Icon name="ic_close" size={20} color="#FFF" />
                </Pressable>
              </ShiftFromTop5>
            </ChildAddTop>
          </OnboardingHeading>
          <ScrollView contentContainerStyle={styles.scrollViewStyle}>
            {privacydata != "" ? (
              <HTML
                contentWidth={width}
                source={{ html: addSpaceToHtml(privacydata) }}
                baseStyle={{...(styles.htmlStyle), direction: appLayoutDirection()}}
                ignoredStyles={["color", "fontSize", "fontFamily"]}
                tagsStyles={{
                  p: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                  h1: { marginBottom: 0, marginTop: 10, textAlign: htmlTextAlign() },
                  h2: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                  h3: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                  h4: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                  h5: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                  h6: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                  span: { marginBottom: 15, marginTop: 0, textAlign: htmlTextAlign() },
                  br: { height: 0 },
                  img: { maxWidth: Dimensions.get("window").width - 50 },
                  iframe: { maxWidth: "100%", height: 200 },
                }}
                renderers={{
                  iframe,
                  // img:(attribs:any):any => {
                  //   const imagePath:any = attribs.src;
                  //   console.log(imagePath,"..imagePath");
                  //   if(imagePath!="" && imagePath!=null && imagePath!=undefined){
                  //   const itemnew:any={
                  //     cover_image:{
                  //       url:imagePath
                  //     }
                  //   };
                  //     return (
                  //       <RenderImage key={imagePath+"/"+Math.random()} uri={imagePath} itemnew={itemnew} toggleSwitchVal={toggleSwitchVal} />

                  //    );
                  //   }
                  // },
                }}
                WebView={WebView}
                defaultWebViewProps={{renderToHardwareTextureAndroid: true}}
                renderersProps={{...htmlListRenderers,
                  iframe: { webViewProps: { allowsFullscreenVideo: true } },
                }}
              />
            ) : null}
          </ScrollView>
        </OnboardingContainer>
      </View>
    </>
  );
};

export default PrivacyPolicy;
