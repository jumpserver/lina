import { defineAsyncComponent, h, markRaw, resolveComponent } from 'vue'
import Link from './Link.vue'
import Select2 from './Select2.vue'
import TagInput from './TagInput.vue'
import Switcher from './Switcher.vue'
import Checkbox from './Checkbox.vue'
import AttrInput from './AttrInput.vue'
import UploadKey from './UploadKey.vue'
import PhoneInput from './PhoneInput.vue'
import UploadField from './UploadField.vue'
import AvatarUploadField from './AvatarUploadField.vue'
import UpdateToken from './UpdateToken.vue'
import UploadSecret from './UploadSecret.vue'
import TextReadonly from './TextReadonly.vue'
import DynamicInput from './DynamicInput.vue'
import WeekCronSelect from './WeekCronSelect.vue'
import BoolTextReadonly from './BoolTextReadonly.vue'
import NestedObjectSelect2 from './NestedObjectSelect2.vue'
import DatetimeRangePicker from './DatetimeRangePicker.vue'
import JSONManyToManySelect from './JSONManyToManySelect/index.vue'
import PasswordRule from './PasswordRule.vue'
import ResourceSelect from './ResourceSelect/index.vue'
import NodeSelect from './NodeSelect/index.vue'
import JsonEditorPlaceholder from './JsonEditorPlaceholder.vue'
import { userPasswordRules } from './userPasswordRules'

const PasswordInputPlaceholder = markRaw({
  name: 'PasswordInputPlaceholder',
  inheritAttrs: false,
  emits: ['feedback', 'input', 'score', 'update:modelValue'],
  render() {
    const ElInput = resolveComponent('el-input')
    return h(
      'div',
      {
        class: 'password-input',
        style: { display: 'flex', flexDirection: 'column', width: '100%' },
        'aria-busy': 'true'
      },
      [
        h(ElInput, {
          class: 'password-input__field',
          disabled: true,
          modelValue: '',
          type: 'password'
        })
      ]
    )
  }
})

const JsonEditor = markRaw(
  defineAsyncComponent({
    loader: () => import('./JsonEditor.vue'),
    loadingComponent: JsonEditorPlaceholder,
    delay: 0
  })
)
const PasswordInput = markRaw(
  defineAsyncComponent({
    loader: () => import('./PasswordInput.vue'),
    loadingComponent: PasswordInputPlaceholder,
    delay: 0
  })
)
const UserPassword = markRaw(
  defineAsyncComponent({
    loader: () => import('./UserPassword.vue'),
    loadingComponent: PasswordInputPlaceholder,
    delay: 0
  })
)
UserPassword.rules = userPasswordRules

export default {
  Link,
  Switcher,
  Checkbox,
  Select2,
  TagInput,
  AttrInput,
  UploadKey,
  JsonEditor,
  UpdateToken,
  PhoneInput,
  UploadField,
  AvatarUploadField,
  UserPassword,
  DynamicInput,
  PasswordInput,
  UploadSecret,
  PasswordRule,
  TextReadonly,
  WeekCronSelect,
  BoolTextReadonly,
  NestedObjectSelect2,
  DatetimeRangePicker,
  JSONManyToManySelect,
  ResourceSelect,
  NodeSelect
}

export {
  Link,
  Switcher,
  Checkbox,
  Select2,
  TagInput,
  AttrInput,
  UploadKey,
  JsonEditor,
  UpdateToken,
  PhoneInput,
  UploadField,
  AvatarUploadField,
  UserPassword,
  DynamicInput,
  PasswordInput,
  UploadSecret,
  PasswordRule,
  TextReadonly,
  WeekCronSelect,
  BoolTextReadonly,
  NestedObjectSelect2,
  DatetimeRangePicker,
  JSONManyToManySelect,
  ResourceSelect,
  NodeSelect
}
