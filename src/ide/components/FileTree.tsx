import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {colors} from '../theme';
import {FileNode} from '../fs/workspace';
import Icon from './Icon';

interface Props {
  nodes: FileNode[];
  activePath?: string;
  onOpen: (node: FileNode) => void;
  onLongPress: (node: FileNode) => void;
}

const NodeIcon: React.FC<{node: FileNode}> = ({node}) => {
  if (node.isDir) {return <Icon name="folder" size={15} color={colors.text} />;}
  if (node.name.endsWith('.go')) {return <Icon name="go" size={13} color={colors.go} />;}
  return <Icon name="file" size={14} color={colors.textDim} />;
};

const Row: React.FC<{
  node: FileNode;
  depth: number;
  activePath?: string;
  onOpen: Props['onOpen'];
  onLongPress: Props['onLongPress'];
}> = ({node, depth, activePath, onOpen, onLongPress}) => {
  const active = node.path === activePath;
  return (
    <>
      <TouchableOpacity
        onPress={() => onOpen(node)}
        onLongPress={() => onLongPress(node)}
        style={[styles.row, active && styles.rowActive, {paddingLeft: 8 + depth * 14}]}>
        <View style={styles.icon}>
          <NodeIcon node={node} />
        </View>
        <Text style={[styles.name, active && styles.nameActive]} numberOfLines={1}>
          {node.name}
        </Text>
      </TouchableOpacity>
      {node.isDir &&
        node.children?.map(child => (
          <Row
            key={child.path}
            node={child}
            depth={depth + 1}
            activePath={activePath}
            onOpen={onOpen}
            onLongPress={onLongPress}
          />
        ))}
    </>
  );
};

const FileTree: React.FC<Props> = ({nodes, activePath, onOpen, onLongPress}) => {
  return (
    <ScrollView style={styles.container}>
      {nodes.length === 0 ? (
        <Text style={styles.empty}>No files yet</Text>
      ) : (
        nodes.map(n => (
          <Row
            key={n.path}
            node={n}
            depth={0}
            activePath={activePath}
            onOpen={onOpen}
            onLongPress={onLongPress}
          />
        ))
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingRight: 8},
  rowActive: {backgroundColor: colors.selection},
  icon: {width: 16, alignItems: 'center', marginRight: 6},
  name: {color: colors.text, fontSize: 13, flex: 1},
  nameActive: {color: colors.textBright},
  empty: {color: colors.textDim, fontSize: 12, padding: 12},
});

export default FileTree;
