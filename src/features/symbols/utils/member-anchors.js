export const MEMBER_ANCHOR_PREFIX = 'member-';

function decodedPath(path) {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

export function memberAnchorId(memberPath, ownerPath) {
  const ownerPrefix = `${ownerPath}/`;
  const relativePath = memberPath.startsWith(ownerPrefix) ? memberPath.slice(ownerPrefix.length) : memberPath;
  return `${MEMBER_ANCHOR_PREFIX}${decodedPath(relativePath)}`;
}

export function fragmentTargetOf(hash) {
  if (!hash || hash.length < 2) {
    return null;
  }
  return decodedPath(hash.slice(1));
}
