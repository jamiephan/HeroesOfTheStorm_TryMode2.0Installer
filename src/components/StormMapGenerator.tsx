import { Alert, Card, Col, Row } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import ExternalLink from './shared/ExternalLink';
import IconButton from './shared/IconButton';
import { IconClose, IconLaunch } from './shared/Icons';

export default function StormMapGenerator() {
  const {
    state,
    slots,
    confirmReplaceMap,
    updateSettings,
    openStormMapGenerator,
    closeStormMapGenerator,
  } = useGlobalContext();

  const settings = state.settings;
  if (!settings) return null;

  return (
    <>
      {settings.showStormMapGeneratorDescription && (
        <Alert
          variant="dark"
          className="mb-3"
          closeVariant="white"
          dismissible
          onClose={() =>
            void updateSettings({
              showStormMapGeneratorDescription: false,
            })
          }
        >
          <p className="mb-0">
            This section allows you to generate your custom map from{' '}
            <ExternalLink href="https://stormmap.jamiephan.net/">Storm Map Generator</ExternalLink>{' '}
            (
            <ExternalLink href="https://github.com/jamiephan/HeroesOfTheStorm_StormMapGenerator">
              Source Code
            </ExternalLink>
            ) and install it directly to the game modes without manually downloading and installing
            it.
          </p>
        </Alert>
      )}
      <Row xs={2} lg={4} className="g-3">
        {slots.map((slot) => {
          return (
            <Col key={slot.id}>
              <Card border="primary" className="h-100">
                <Card.Body className="d-flex flex-lg-column align-items-center justify-content-between gap-2">
                  <Card.Title as="h3" className="h6 mb-0">
                    {slot.name}
                  </Card.Title>
                  {!slot.generatorOpen ? (
                    <IconButton
                      variant="primary"
                      onClick={() =>
                        confirmReplaceMap(
                          slot,
                          'the map you generate',
                          () => void openStormMapGenerator(slot.id),
                        )
                      }
                      icon={<IconLaunch />}
                    >
                      Launch
                    </IconButton>
                  ) : (
                    <IconButton
                      variant="danger"
                      onClick={() => void closeStormMapGenerator(slot.id)}
                      icon={<IconClose />}
                    >
                      Force Close
                    </IconButton>
                  )}
                </Card.Body>
              </Card>
            </Col>
          );
        })}
      </Row>
    </>
  );
}
