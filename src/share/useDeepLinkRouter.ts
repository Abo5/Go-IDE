import {useEffect} from 'react';
import {Linking} from 'react-native';
import {NavigationProp, useNavigation} from '@react-navigation/native';
import {parseDeepLink} from './deepLink';
import {useActiveWorkspaceID} from '../workspace/react';
import {RootStackParamList} from '../App';

/**
 * Listens for incoming deep links and routes them to the appropriate
 * screen. Mount this once near the root of the navigation tree.
 */
export function useDeepLinkRouter(): void {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const {setID: setActiveWorkspace} = useActiveWorkspaceID();

  useEffect(() => {
    const handleURL = (url: string | null) => {
      if (!url) {return;}
      const link = parseDeepLink(url);
      switch (link.kind) {
        case 'share':
          navigation.navigate('ShareImport', {token: link.token});
          return;
        case 'workspace':
          setActiveWorkspace(link.workspaceID);
          navigation.navigate('Workspace');
          return;
        default:
          return;
      }
    };

    // Cold-start link.
    Linking.getInitialURL().then(handleURL).catch(() => {});

    // Warm links.
    const sub = Linking.addEventListener('url', e => handleURL(e.url));
    return () => sub.remove();
  }, [navigation, setActiveWorkspace]);
}
