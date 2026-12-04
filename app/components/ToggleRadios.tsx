import { Heading4Centerr } from "@styles/typography";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { FDirRow } from "./shared/FlexBoxStyle";
import Icon from "./shared/Icon";
import Radio, {
  RadioActive,
  RadioBoxContainer,
  RadioItem,
  RadioOuter,
} from './shared/radio';


const styles = StyleSheet.create({
  checkbox: { borderRadius: 50, borderWidth: 1 },
  checkboxItem: { borderRadius: 50 },
  heading3: { flexShrink: 1, lineHeight: 25 },
  lastView: { flexDirection: "row", flex: 1, margin: 12 },
});

const ToggleRadios = (props: any): any => {
  const {options,defaultValue} = props;
  const [checkedItem, setCheckedItem] = useState(
    defaultValue ? defaultValue : null
  );
  useEffect(() => {
    setCheckedItem(defaultValue);
  }, [defaultValue]);
  return (
    <>
      <RadioBoxContainer>
        <FDirRow>
          {options.map((item: (typeof options)[0], index: number) => {
            return (
              <RadioOuter key={index}>
                <Pressable testID={`${props.testID ?? "radio-option"}-${item.unique_name ?? item.id}`}
                  style={{ flexDirection: "row" }}
                  onPress={(): any => {
                    setCheckedItem(item);
                    props.getCheckedItem(item);
                  }}
                >
                  <RadioItem>
                    <View>
                      {checkedItem?.title && checkedItem.title == item.title ? (
                        <RadioActive>
                          <Icon name="ic_tick" size={12} color="#fff" />
                        </RadioActive>
                      ) : (
                        <Radio></Radio>
                      )}
                    </View>
                  </RadioItem>

                  <View style={styles.lastView}>
                    {
                      <Heading4Centerr
                        style={styles.heading3}
                        numberOfLines={2}
                      >
                        {item.title}{" "}
                      </Heading4Centerr>
                    }
                  </View>
                </Pressable>
              </RadioOuter>
            );
          })}
        </FDirRow>
      </RadioBoxContainer>
    </>
  );
};
export default ToggleRadios;
