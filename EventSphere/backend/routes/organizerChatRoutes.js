const express = require('express');
const Event = require('../models/Event');
const authMiddleware = require('../middleware/authMiddleware');
const { organizerMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();

// Get chat messages for an event (organizers only)
router.get('/event/:eventId/chat', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId)
      .populate('chatMessages.user', 'name email')
      .populate('organizers.user', 'name email');

    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user is an organizer
    const isOrganizer = event.organizers.some(
      org => org.user._id.toString() === req.user._id.toString()
    );

    if (!isOrganizer) {
      return res.status(403).json({ message: 'Only organizers can access event chat' });
    }

    res.json({
      messages: event.chatMessages,
      organizers: event.organizers
    });
  } catch (error) {
    console.error('Get chat messages error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Add message to event chat (organizers only)
router.post('/event/:eventId/chat', authMiddleware, async (req, res) => {
  try {
    const { message, isVote, voteOptions } = req.body;
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user is an organizer
    const isOrganizer = event.organizers.some(
      org => org.user._id.toString() === req.user._id.toString()
    );

    if (!isOrganizer) {
      return res.status(403).json({ message: 'Only organizers can post in event chat' });
    }

    const chatMessage = {
      user: req.user._id,
      message,
      isVote: isVote || false,
      voteOptions: isVote ? voteOptions : undefined,
      votes: []
    };

    event.chatMessages.push(chatMessage);
    await event.save();

    const populatedEvent = await Event.findById(event._id)
      .populate('chatMessages.user', 'name email');

    const newMessage = populatedEvent.chatMessages[populatedEvent.chatMessages.length - 1];

    res.status(201).json({
      message: 'Message added successfully',
      chatMessage: newMessage
    });
  } catch (error) {
    console.error('Add chat message error:', error);
    res.status(500).json({ message: 'Server error during message posting' });
  }
});

// Vote on a chat message (organizers only)
router.post('/event/:eventId/chat/:messageId/vote', authMiddleware, async (req, res) => {
  try {
    const { vote, voteOption } = req.body;
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user is an organizer
    const isOrganizer = event.organizers.some(
      org => org.user._id.toString() === req.user._id.toString()
    );

    if (!isOrganizer) {
      return res.status(403).json({ message: 'Only organizers can vote' });
    }

    const chatMessage = event.chatMessages.id(req.params.messageId);
    if (!chatMessage) {
      return res.status(404).json({ message: 'Message not found' });
    }

    if (!chatMessage.isVote) {
      return res.status(400).json({ message: 'This message is not a voting message' });
    }

    // Check if user already voted
    const existingVote = chatMessage.votes.find(
      v => v.user.toString() === req.user._id.toString()
    );

    if (existingVote) {
      existingVote.vote = vote;
      existingVote.voteOption = voteOption;
    } else {
      chatMessage.votes.push({
        user: req.user._id,
        vote,
        voteOption
      });
    }

    await event.save();

    const populatedEvent = await Event.findById(event._id)
      .populate('chatMessages.user', 'name email')
      .populate('chatMessages.votes.user', 'name email');

    const updatedMessage = populatedEvent.chatMessages.id(req.params.messageId);

    res.json({
      message: 'Vote recorded successfully',
      chatMessage: updatedMessage
    });
  } catch (error) {
    console.error('Vote error:', error);
    res.status(500).json({ message: 'Server error during voting' });
  }
});

// Get voting results for a message (organizers only)
router.get('/event/:eventId/chat/:messageId/results', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId)
      .populate('chatMessages.user', 'name email')
      .populate('chatMessages.votes.user', 'name email');

    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user is an organizer
    const isOrganizer = event.organizers.some(
      org => org.user._id.toString() === req.user._id.toString()
    );

    if (!isOrganizer) {
      return res.status(403).json({ message: 'Only organizers can view voting results' });
    }

    const chatMessage = event.chatMessages.id(req.params.messageId);
    if (!chatMessage) {
      return res.status(404).json({ message: 'Message not found' });
    }

    if (!chatMessage.isVote) {
      return res.status(400).json({ message: 'This message is not a voting message' });
    }

    // Calculate voting results
    const results = {};
    chatMessage.votes.forEach(vote => {
      const option = vote.voteOption || vote.vote;
      if (!results[option]) {
        results[option] = { count: 0, voters: [] };
      }
      results[option].count++;
      results[option].voters.push({
        user: vote.user,
        votedAt: vote.votedAt
      });
    });

    res.json({
      message: 'Voting results retrieved successfully',
      results,
      totalVotes: chatMessage.votes.length,
      totalOrganizers: event.organizers.length
    });
  } catch (error) {
    console.error('Get voting results error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete a chat message (only by the author or event admin)
router.delete('/event/:eventId/chat/:messageId', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user is an organizer
    const isOrganizer = event.organizers.some(
      org => org.user._id.toString() === req.user._id.toString()
    );

    if (!isOrganizer) {
      return res.status(403).json({ message: 'Only organizers can delete messages' });
    }

    const chatMessage = event.chatMessages.id(req.params.messageId);
    if (!chatMessage) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Check if user is the author or an admin
    const isAuthor = chatMessage.user.toString() === req.user._id.toString();
    const isAdmin = event.organizers.some(
      org => org.user._id.toString() === req.user._id.toString() && org.role === 'admin'
    );

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to delete this message' });
    }

    chatMessage.remove();
    await event.save();

    res.json({ message: 'Message deleted successfully' });
  } catch (error) {
    console.error('Delete message error:', error);
    res.status(500).json({ message: 'Server error during message deletion' });
  }
});

// Get organizer collaboration summary
router.get('/event/:eventId/collaboration-summary', authMiddleware, async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId)
      .populate('organizers.user', 'name email')
      .populate('chatMessages.user', 'name email');

    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Check if user is an organizer
    const isOrganizer = event.organizers.some(
      org => org.user._id.toString() === req.user._id.toString()
    );

    if (!isOrganizer) {
      return res.status(403).json({ message: 'Only organizers can view collaboration summary' });
    }

    // Calculate collaboration metrics
    const totalMessages = event.chatMessages.length;
    const votingMessages = event.chatMessages.filter(msg => msg.isVote).length;
    const totalVotes = event.chatMessages.reduce((sum, msg) => sum + msg.votes.length, 0);
    
    const organizerActivity = event.organizers.map(org => {
      const messages = event.chatMessages.filter(msg => 
        msg.user._id.toString() === org.user._id.toString()
      );
      const votes = event.chatMessages.reduce((sum, msg) => 
        sum + msg.votes.filter(vote => vote.user.toString() === org.user._id.toString()).length, 0
      );
      
      return {
        organizer: org.user,
        role: org.role,
        messageCount: messages.length,
        voteCount: votes,
        lastActivity: messages.length > 0 ? 
          Math.max(...messages.map(m => new Date(m.timestamp).getTime())) : null
      };
    });

    res.json({
      message: 'Collaboration summary retrieved successfully',
      summary: {
        totalMessages,
        votingMessages,
        totalVotes,
        organizerActivity,
        recentMessages: event.chatMessages.slice(-10).reverse()
      }
    });
  } catch (error) {
    console.error('Get collaboration summary error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
