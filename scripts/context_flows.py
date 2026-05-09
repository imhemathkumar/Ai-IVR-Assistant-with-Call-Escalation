"""
Context-aware flow system for structured chatbot interactions.
Maintains conversation context, tracks required information, and guides users through multi-step processes.
"""

from dataclasses import dataclass, field, asdict
from enum import Enum
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta

class FlowType(Enum):
    """Types of guided conversation flows"""
    ORDER_INQUIRY = "order_inquiry"
    ORDER_CANCELLATION = "order_cancellation"
    BILLING_ISSUE = "billing_issue"
    GENERAL_SUPPORT = "general_support"
    ACCOUNT_ISSUE = "account_issue"

class FlowState(Enum):
    """States within a conversation flow"""
    INITIAL = "initial"
    ASKING_NAME = "asking_name"
    COLLECTING_INFO = "collecting_info"
    PROCESSING = "processing"
    COMPLETE = "complete"
    ESCALATED = "escalated"
    NORMAL = "normal"

@dataclass
class FlowContext:
    """Stores contextual information about an ongoing conversation"""
    session_id: str
    flow_type: FlowType
    state: FlowState = FlowState.INITIAL
    
    # Collected information
    order_number: Optional[str] = None
    customer_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    issue_description: Optional[str] = None
    
    # Metadata
    created_at: datetime = field(default_factory=datetime.now)
    updated_at: datetime = field(default_factory=datetime.now)
    last_prompt_type: Optional[str] = None
    retry_count: int = 0
    max_retries: int = 3
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for JSON serialization"""
        d = asdict(self)
        d['flow_type'] = self.flow_type.value
        d['state'] = self.state.value
        d['created_at'] = self.created_at.isoformat()
        d['updated_at'] = self.updated_at.isoformat()
        return d
    
    def is_expired(self, ttl_hours: int = 24) -> bool:
        """Check if context has expired"""
        return datetime.now() - self.updated_at > timedelta(hours=ttl_hours)
    
    def is_info_complete(self) -> bool:
        """Check if all required information has been collected"""
        if self.flow_type == FlowType.ORDER_INQUIRY:
            return bool(self.order_number)
        elif self.flow_type == FlowType.ORDER_CANCELLATION:
            return bool(self.order_number)
        elif self.flow_type == FlowType.BILLING_ISSUE:
            return bool(self.email or self.phone)
        return True

class ContextManager:
    """Manages conversation contexts and flows"""
    
    def __init__(self):
        # In-memory store (replace with Redis/DB for production)
        self._contexts: Dict[str, FlowContext] = {}
        self._flow_states: Dict[str, FlowState] = {}
    
    def create_context(self, session_id: str, flow_type: FlowType) -> FlowContext:
        """Create a new flow context"""
        ctx = FlowContext(session_id=session_id, flow_type=flow_type)
        self._contexts[session_id] = ctx
        return ctx
    
    def get_context(self, session_id: str) -> Optional[FlowContext]:
        """Retrieve existing context"""
        ctx = self._contexts.get(session_id)
        if ctx and ctx.is_expired():
            del self._contexts[session_id]
            return None
        return ctx
    
    def set_flow_state(self, session_id: str, state: FlowState) -> None:
        """Set flow state for a session"""
        self._flow_states[session_id] = state
    
    def get_flow_state(self, session_id: str) -> Optional[FlowState]:
        """Get flow state for a session"""
        return self._flow_states.get(session_id)
    
    def update_context(self, session_id: str, **kwargs) -> Optional[FlowContext]:
        """Update context with new information"""
        ctx = self.get_context(session_id)
        if not ctx:
            return None
        
        for key, value in kwargs.items():
            if hasattr(ctx, key):
                setattr(ctx, key, value)
        
        ctx.updated_at = datetime.now()
        return ctx
    
    def advance_state(self, session_id: str, new_state: FlowState) -> Optional[FlowContext]:
        """Move context to next state"""
        ctx = self.get_context(session_id)
        if ctx:
            ctx.state = new_state
            ctx.updated_at = datetime.now()
        return ctx
    
    def clear_context(self, session_id: str) -> bool:
        """Clear context for session"""
        if session_id in self._contexts:
            del self._contexts[session_id]
        if session_id in self._flow_states:
            del self._flow_states[session_id]
        return True

class FlowOrchestrator:
    """Determines flow type and next steps based on user input"""
    
    # Keywords that trigger specific flows
    FLOW_TRIGGERS = {
        FlowType.ORDER_INQUIRY: [
            "order status", "where is my order", "track order", "order number",
            "when will i receive", "delivery status", "order tracking", "check order"
        ],
        FlowType.ORDER_CANCELLATION: [
            "cancel order", "cancel my order", "stop order", "cancel", "refund",
            "want to cancel", "cancel this order", "would like to cancel"
        ],
        FlowType.BILLING_ISSUE: [
            "billing", "charge", "payment", "invoice", "bill", "charged twice",
            "wrong charge", "refund", "payment issue", "billing problem"
        ],
        FlowType.ACCOUNT_ISSUE: [
            "account", "password", "reset", "login", "can't login", "verify",
            "confirm identity", "security", "locked out"
        ],
    }
    
    REQUIRED_INFO = {
        FlowType.ORDER_INQUIRY: ["order_number"],
        FlowType.ORDER_CANCELLATION: ["order_number"],
        FlowType.BILLING_ISSUE: ["email", "phone"],
        FlowType.ACCOUNT_ISSUE: ["email"],
    }
    
    PROMPT_SEQUENCES = {
        FlowType.ORDER_INQUIRY: [
            "Could you please provide your order number?",
            "Thank you. Let me look up the details for order {order_number}.",
            "Your order is currently in transit. Expected delivery: within 3-5 business days.",
        ],
        FlowType.ORDER_CANCELLATION: [
            "I'd be happy to help cancel your order. What's your order number?",
            "Perfect. I've found order {order_number}. Just to confirm, would you like to proceed with cancellation?",
            "Your order has been cancelled successfully. You'll receive a confirmation email shortly.",
        ],
        FlowType.BILLING_ISSUE: [
            "I can help resolve your billing issue. Could you provide your email or phone number?",
            "Thank you. I've found your account. Can you describe the billing issue?",
            "I understand. Let me escalate this to our billing team for resolution.",
        ],
    }
    
    @staticmethod
    def detect_flow_type(message: str) -> Optional[FlowType]:
        """Detect which flow type the user is inquiring about"""
        msg_lower = message.lower()
        
        for flow_type, keywords in FlowOrchestrator.FLOW_TRIGGERS.items():
            if any(keyword in msg_lower for keyword in keywords):
                return flow_type
        
        return None
    
    @staticmethod
    def extract_order_number(message: str) -> Optional[str]:
        """Extract order number from user message"""
        import re
        order_match = re.search(r"(?:order|purchase)\s*(?:number|#|no\.?)?\s*([A-Za-z0-9-]{3,})", message, re.IGNORECASE)
        if not order_match:
            order_match = re.search(r"\b([A-Za-z0-9-]{6,})\b", message)
        
        if order_match:
            return order_match.group(1).strip()
        return None
    
    @staticmethod
    def get_next_prompt(flow_type: FlowType, context: FlowContext) -> str:
        """Get the next prompt based on flow state and collected info"""
        prompts = FlowOrchestrator.PROMPT_SEQUENCES.get(flow_type, [])
        
        if not context.order_number and flow_type in [FlowType.ORDER_INQUIRY, FlowType.ORDER_CANCELLATION]:
            return prompts[0] if prompts else "What can I help you with?"
        
        if not context.issue_description and flow_type == FlowType.BILLING_ISSUE:
            return "Could you describe the billing issue you're experiencing?"
        
        if context.is_info_complete():
            return prompts[-1] if len(prompts) > 1 else "How else can I help?"
        
        return prompts[min(1, len(prompts)-1)] if len(prompts) > 1 else "Could you provide more details?"
    
    @staticmethod
    def format_response_with_context(template: str, context: FlowContext) -> str:
        """Format response by filling in context variables"""
        response = template
        
        # Replace placeholders with actual values
        if context.order_number:
            response = response.replace("{order_number}", context.order_number)
        if context.customer_name:
            response = response.replace("{name}", context.customer_name)
        
        return response
