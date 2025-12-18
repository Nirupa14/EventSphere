const roleMiddleware = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    if (roles.includes(req.user.role)) {
      next();
    } else {
      res.status(403).json({ message: 'Access denied. Insufficient permissions.' });
    }
  };
};

const organizerMiddleware = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  if (req.user.role === 'organizer') {
    next();
  } else {
    res.status(403).json({ message: 'Access denied. Organizer role required.' });
  }
};

const participantMiddleware = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  if (req.user.role === 'participant') {
    next();
  } else {
    res.status(403).json({ message: 'Access denied. Participant role required.' });
  }
};

module.exports = {
  roleMiddleware,
  organizerMiddleware,
  participantMiddleware
};
