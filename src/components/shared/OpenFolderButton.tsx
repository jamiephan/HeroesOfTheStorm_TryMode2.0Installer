import { Button, type ButtonProps } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';

interface OpenFolderButtonProps extends ButtonProps {
  path: string;
}

export default function OpenFolderButton({ path, onClick, ...rest }: OpenFolderButtonProps) {
  const { openFolder } = useGlobalContext();

  return (
    <Button
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        void openFolder(path);
      }}
    />
  );
}
