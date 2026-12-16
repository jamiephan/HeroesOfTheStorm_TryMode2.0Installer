import type { ReactNode } from 'react';
import { Badge, Button, ButtonGroup, Form } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';
import type { BooleanSettingKey } from '../../types';

export interface CustomConfigAction {
  text: string;
  variant?: string;
  icon?: ReactNode;
  action: () => void;
}

interface BoolConfigEntryProps {
  type?: 'bool';
  settingKey: BooleanSettingKey;
  description: string;
  required?: boolean;
}

interface CustomConfigEntryProps {
  type: 'custom';
  settingKey: string;
  description: string;
  required?: boolean;
  valueDisplay: string;
  badgeText?: string | null;
  customActions: CustomConfigAction[];
}

export type ConfigEntryProps = BoolConfigEntryProps | CustomConfigEntryProps;

export default function ConfigEntry(props: ConfigEntryProps) {
  const { state, updateSettings } = useGlobalContext();

  const isCustom = props.type === 'custom';
  const boolValue = !isCustom && Boolean(state.settings?.[props.settingKey]);
  const valueString = isCustom ? props.valueDisplay : boolValue ? 'true' : 'false';
  const badgeText = isCustom ? (props.badgeText ?? null) : null;

  return (
    <tr className="align-middle">
      <td>{props.settingKey}</td>
      <td>
        {props.description} <b>({props.required ? 'Required*' : 'Optional'})</b>
      </td>
      <td style={{ overflowWrap: 'anywhere' }}>
        <code>{valueString}</code>
        {badgeText && (
          <div>
            <Badge bg="info" className="mt-1">
              {badgeText}
            </Badge>
          </div>
        )}
      </td>
      <td>
        {isCustom ? (
          <ButtonGroup>
            {props.customActions.map((item) => (
              <Button
                key={item.text}
                variant={item.variant ?? 'primary'}
                className="d-inline-flex align-items-center gap-1"
                onClick={item.action}
              >
                {item.icon}
                <span>{item.text}</span>
              </Button>
            ))}
          </ButtonGroup>
        ) : (
          <Form.Check
            type="switch"
            role="switch"
            id={`config-switch-${props.settingKey}`}
            className="mb-0"
            checked={boolValue}
            aria-label={`Toggle ${props.settingKey}`}
            onChange={() => {
              void updateSettings({ [props.settingKey]: !boolValue });
            }}
          />
        )}
      </td>
    </tr>
  );
}
