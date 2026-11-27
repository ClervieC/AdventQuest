import { StyleSheet, Text, View } from 'react-native';
import { avatarEmoji, titleLabel } from '../../constants/cosmetics';
import { useI18n } from '../../services/i18n';

/** Pseudo d'un joueur dans un classement : avatar devant, titre en dessous */
export function PlayerName({
  username,
  avatar,
  title,
  isMe,
  isTester,
}: {
  username: string;
  avatar?: string | null;
  title?: string | null;
  isMe?: boolean;
  isTester?: boolean;
}) {
  const { tr, l } = useI18n();
  const emoji = avatarEmoji(avatar);
  const label = titleLabel(title);
  return (
    <View style={styles.box}>
      <Text style={[styles.name, isMe && styles.nameMe]} numberOfLines={1}>
        {emoji ? `${emoji} ` : ''}
        {username}
        {isMe ? tr(' (toi)', ' (you)') : ''}
        {isTester ? ' 🧪' : ''}
      </Text>
      {label && (
        <Text style={styles.title} numberOfLines={1}>
          {l(label)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexShrink: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  nameMe: {
    color: '#c4b5fd',
  },
  title: {
    fontSize: 11,
    fontWeight: '700',
    color: '#a78bfa',
    marginTop: 1,
  },
});
