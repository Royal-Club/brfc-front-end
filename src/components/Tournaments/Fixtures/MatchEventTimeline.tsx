import React, { useState } from "react";
import { Card, Empty, Typography, Spin, theme, Button, Modal, message, Tooltip, Space, Tag, Form, InputNumber } from "antd";
import { DeleteOutlined, EditOutlined } from "@ant-design/icons";
import { useSelector } from "react-redux";
import { IMatchEvent } from "../../../state/features/fixtures/fixtureTypes";
import { useGetMatchEventsQuery, useDeleteMatchEventMutation, useUpdateMatchEventMutation } from "../../../state/features/fixtures/fixturesSlice";
import { selectLoginInfo } from "../../../state/slices/loginInfoSlice";
import { canConductMatches, isSuperAdmin } from "../../../utils/roleUtils";
import { goalCreditedTeamId } from "../../../utils/matchResult";

// Import event images
import goalIcon from "../../../assets/matchDetails/goal.png";
import assistIcon from "../../../assets/matchDetails/assist.png";
import yellowCardIcon from "../../../assets/matchDetails/yolo_card.png";
import redCardIcon from "../../../assets/matchDetails/red_card.png";
import substituteIcon from "../../../assets/matchDetails/substitute.png";
import injuryIcon from "../../../assets/matchDetails/injury.png";

const { Text } = Typography;
const { useToken } = theme;

interface MatchEventTimelineProps {
  matchId: number;
  homeTeamId: number;
  awayTeamId: number;
  matchDurationMinutes?: number;
  elapsedTimeSeconds?: number;
  startedAt?: string | null;
  completedAt?: string | null;
  /** Decides who may edit or delete events, as on the server. */
  matchStatus?: string;
}

export default function MatchEventTimeline({
  matchId,
  homeTeamId,
  awayTeamId,
  matchDurationMinutes,
  elapsedTimeSeconds,
  startedAt,
  completedAt,
  matchStatus,
}: MatchEventTimelineProps) {
  const { token } = useToken();
  const [form] = Form.useForm();
  const { data: eventsData, isLoading, refetch } = useGetMatchEventsQuery({ matchId });
  const [deleteMatchEvent] = useDeleteMatchEventMutation();
  const [updateMatchEvent, { isLoading: isUpdating }] = useUpdateMatchEventMutation();
  const [editingEvent, setEditingEvent] = useState<IMatchEvent | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const loginInfo = useSelector(selectLoginInfo);
  const roles = loginInfo.roles || [];
  // The server's rule: whoever runs the match changes its events while it is played; once it is
  // completed, only SUPERADMIN. A cancelled match has none.
  const canChangeEvents =
    matchStatus === "COMPLETED"
      ? isSuperAdmin(roles)
      : matchStatus === "CANCELLED"
      ? false
      : canConductMatches(roles);

  const events = eventsData?.content || [];

  // Helper function to format event time as MM:SS
  const formatEventTime = (event: IMatchEvent): string => {
    // For MATCH_STARTED, always show 0:00
    if (event.eventType === "MATCH_STARTED") {
      return "0:00";
    }
    
    // For MATCH_COMPLETED, the final clock time: the time played, pauses excluded. Matches completed
    // before the clock kept it fall back to kick-off to final whistle.
    if (event.eventType === "MATCH_COMPLETED") {
      if (elapsedTimeSeconds) {
        const minutes = Math.floor(elapsedTimeSeconds / 60);
        const seconds = elapsedTimeSeconds % 60;
        return `${minutes}:${seconds.toString().padStart(2, '0')}`;
      }
      if (startedAt && completedAt) {
        try {
          const startTime = new Date(startedAt).getTime();
          const endTime = new Date(completedAt).getTime();
          const diffSeconds = Math.floor((endTime - startTime) / 1000);
          if (diffSeconds >= 0) {
            const minutes = Math.floor(diffSeconds / 60);
            const seconds = diffSeconds % 60;
            return `${minutes}:${seconds.toString().padStart(2, '0')}`;
          }
        } catch (e) {
          // Fall through to other methods
        }
      }
      // Fallback to matchDurationMinutes or elapsedTimeSeconds
      if (matchDurationMinutes) {
        const minutes = matchDurationMinutes;
        const seconds = 0; // Completed at full duration
        return `${minutes}:${seconds.toString().padStart(2, '0')}`;
      } else if (elapsedTimeSeconds !== undefined && elapsedTimeSeconds !== null) {
        const minutes = Math.floor(elapsedTimeSeconds / 60);
        const seconds = elapsedTimeSeconds % 60;
        return `${minutes}:${seconds.toString().padStart(2, '0')}`;
      } else if (event.eventTime > 0) {
        // Fallback to eventTime if available
        const minutes = event.eventTime;
        return `${minutes}:00`;
      }
      return "0:00";
    }
    
    // For regular events, eventTime is the source of truth (supports manual/edited minute).
    if (event.eventTime !== undefined && event.eventTime !== null) {
      const minutes = Math.max(0, Math.floor(Number(event.eventTime) || 0));
      return `${minutes}:00`;
    }

    // Fallback to createdDate-based calculation for legacy events missing eventTime.
    if (startedAt && event.createdDate) {
      try {
        const startTime = new Date(startedAt).getTime();
        const eventTime = new Date(event.createdDate).getTime();
        const diffSeconds = Math.floor((eventTime - startTime) / 1000);
        if (diffSeconds >= 0) {
          const minutes = Math.floor(diffSeconds / 60);
          const seconds = diffSeconds % 60;
          return `${minutes}:${seconds.toString().padStart(2, '0')}`;
        }
      } catch (e) {
        // Fall through to default
      }
    }
    
    // Fallback: eventTime is in minutes, show as MM:00
    const minutes = event.eventTime || 0;
    return `${minutes}:00`;
  };

  const handleDeleteEvent = async (eventId: number) => {
    Modal.confirm({
      title: "Delete Event",
      content: "Are you sure you want to delete this event? This action cannot be undone.",
      okText: "Yes, Delete",
      okType: "danger",
      cancelText: "Cancel",
      onOk: async () => {
        try {
          const result = await deleteMatchEvent({ matchId, eventId }).unwrap();
          message.success("Event deleted successfully");
          // Manually refetch events to ensure UI updates immediately
          refetch();
          return result;
        } catch (error: any) {
          console.error("Delete event error:", error);
          // Handle different error statuses - safely extract error message
          let errorMessage = "Failed to delete event";
          
          try {
            // RTK Query error structure: error.data or error.error
            const errorData = error?.data || error?.error || error;
            
            // Check status code
            const status = error?.status || errorData?.statusCode || errorData?.status;
            
            if (status === 409 || status === "CONFLICT") {
              errorMessage = errorData?.message || 
                            errorData?.detail || 
                            errorData?.error || 
                            "Cannot delete events from completed matches. The match has already been completed.";
            } else if (status === 404 || status === "NOT_FOUND") {
              errorMessage = errorData?.message || 
                            errorData?.detail || 
                            "Event not found. It may have already been deleted.";
            } else {
              // Try to extract message from various possible locations
              errorMessage = errorData?.message || 
                           errorData?.detail || 
                           errorData?.error || 
                           error?.message || 
                           (typeof errorData === 'string' ? errorData : "Failed to delete event");
            }
          } catch (parseError) {
            // If error parsing fails, use a safe default message
            console.error("Error parsing error object:", parseError);
            errorMessage = "Failed to delete event. The match may have been completed.";
          }
          
          message.error(errorMessage);
          // Don't reject the promise - let the modal close after showing the error
          // This prevents uncaught promise rejection errors
        }
      },
    });
  };

  const openEditModal = (event: IMatchEvent) => {
    setEditingEvent(event);
    form.setFieldsValue({
      eventTime: event.eventTime,
    });
    setIsEditModalOpen(true);
  };

  const handleUpdateEvent = async () => {
    if (!editingEvent) return;

    try {
      const values = await form.validateFields();
      await updateMatchEvent({
        matchId,
        eventId: editingEvent.id,
        body: {
          eventTime: Math.max(0, Math.min(150, Math.floor(values.eventTime))),
        },
      }).unwrap();

      message.success("Event updated successfully");
      setIsEditModalOpen(false);
      setEditingEvent(null);
      form.resetFields();
      refetch();
    } catch (error: any) {
      if (error?.errorFields) {
        return;
      }
      const errorData = error?.data || error?.error || error;
      const errorMessage =
        errorData?.message ||
        errorData?.detail ||
        errorData?.error ||
        "Failed to update event";
      message.error(errorMessage);
    }
  };

  // Helper function to get event icon image
  const getEventIcon = (eventType: string): string => {
    switch (eventType) {
      case "GOAL":
      case "OWN_GOAL":
        return goalIcon;
      case "ASSIST":
        return assistIcon;
      case "YELLOW_CARD":
        return yellowCardIcon;
      case "RED_CARD":
        return redCardIcon;
      case "SUBSTITUTION":
        return substituteIcon;
      case "INJURY":
        return injuryIcon;
      case "MATCH_STARTED":
      case "MATCH_COMPLETED":
        // Use goal icon as placeholder for system events
        return goalIcon;
      default:
        return goalIcon;
    }
  };

  // Helper function to get event color
  const getEventColor = (eventType: string): string => {
    switch (eventType) {
      case "GOAL":
        return "#52c41a";
      case "OWN_GOAL":
        return "#13c2c2";
      case "ASSIST":
        return "#1890ff";
      case "YELLOW_CARD":
        return "#faad14";
      case "RED_CARD":
        return "#f5222d";
      case "SUBSTITUTION":
        return "#722ed1";
      case "INJURY":
        return "#fa8c16";
      case "MATCH_STARTED":
        return "#52c41a"; // Green for start
      case "MATCH_COMPLETED":
        return "#1890ff"; // Blue for completion
      default:
        return "#8c8c8c";
    }
  };

  if (isLoading) {
    return (
      <div style={{ height: 500, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Spin size="large" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div style={{ height: 500, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Empty
          description="No events recorded yet"
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      </div>
    );
  }

  return (
    <div style={{ position: "relative" }}>
      {/* Header */}
      <div className="timeline-header" style={{
        marginBottom: 16,
        paddingBottom: 12,
        borderBottom: `1px solid ${token.colorBorder}`,
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}>
        <span style={{ fontSize: 16, fontWeight: 600 }}>Match Events Timeline</span>
        <Tag color="blue" style={{ fontSize: 11 }}>{events.length} events</Tag>
      </div>

      <div
        className="timeline-container"
        style={{
          position: "relative",
          overflowY: "auto",
          overflowX: "hidden",
          maxHeight: "540px",
          paddingBottom: 20,
        }}
      >
        <div style={{ position: "relative", minHeight: "100%" }}>
          {/* Center Timeline Line - starts from bottom of Match Started, ends at top of Match Completed */}
          <div
            className="timeline-dotted-line"
            style={{
              position: "absolute",
              left: "50%",
              top: "115px",
              width: 0,
              height: "calc(100% - 200px)",
              borderLeft: `3px dotted ${token.colorBorder}`,
              transform: "translateX(-50%)",
              zIndex: 0,
              pointerEvents: "none",
            }}
          />

          {/* Events */}
          {events.map((event: IMatchEvent, index: number) => {
          // System events (MATCH_STARTED, MATCH_COMPLETED) are centered
          const isSystemEvent = event.eventType === "MATCH_STARTED" || event.eventType === "MATCH_COMPLETED";
          // An own goal sits with the side it counts for; every other event with the player's team.
          const sideTeamId =
            event.eventType === "OWN_GOAL"
              ? goalCreditedTeamId(event, homeTeamId, awayTeamId)
              : event.teamId;
          const isHomeTeam = sideTeamId != null && sideTeamId === homeTeamId;
          const eventColor = getEventColor(event.eventType);

          // Render system events centered
          if (isSystemEvent) {
            return (
              <div
                key={event.id}
                className="timeline-system-event"
                style={{
                  position: "relative",
                  marginBottom: 24,
                  marginTop: 12,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingLeft: 24,
                  paddingRight: 24,
                  minHeight: 80,
                }}
              >
                {/* Timeline Circle */}
                <div
                  className="timeline-circle-wrapper"
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: 0,
                    transform: "translateX(-50%)",
                    zIndex: 2,
                  }}
                >
                  <div
                    className="timeline-circle timeline-circle-system"
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: "50%",
                      background: eventColor,
                      border: `4px solid ${token.colorBgContainer}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow: `0 2px 8px ${eventColor}40`,
                    }}
                  >
                    <Text
                      strong
                      style={{
                        fontSize: 12,
                        color: "white",
                      }}
                    >
                      {formatEventTime(event)}
                    </Text>
                  </div>
                </div>

                {/* Centered Event Card */}
                <Card
                  size="small"
                  hoverable
                  className="timeline-event-card timeline-system-card"
                  style={{
                    background: `linear-gradient(135deg, ${eventColor}15 0%, ${eventColor}08 100%)`,
                    border: `2px solid ${eventColor}50`,
                    borderRadius: 12,
                    boxShadow: `0 4px 12px ${eventColor}20`,
                    position: "relative",
                    overflow: "visible",
                    transition: "all 0.3s ease",
                    width: "75%",
                    maxWidth: 500,
                    marginTop: 30,
                    marginBottom: 20,
                  }}
                  bodyStyle={{ padding: "16px 20px" }}
                >
                  {canChangeEvents && (
                    <Space size={4} style={{ position: "absolute", top: 4, right: 4, zIndex: 100 }}>
                      <Tooltip title="Edit Event">
                        <Button
                          type="text"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(event);
                          }}
                          style={{
                            padding: "4px 8px",
                            minWidth: 32,
                            height: 32,
                            background: "rgba(255, 255, 255, 0.95)",
                            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
                            borderRadius: 4,
                            color: "rgba(0, 0, 0, 0.85)",
                          }}
                        />
                      </Tooltip>
                      <Tooltip title="Delete Event">
                        <Button
                          type="text"
                          danger
                          size="small"
                          icon={<DeleteOutlined />}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteEvent(event.id);
                          }}
                          style={{
                            padding: "4px 8px",
                            minWidth: 32,
                            height: 32,
                            background: "rgba(255, 255, 255, 0.95)",
                            boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
                            borderRadius: 4,
                          }}
                        />
                      </Tooltip>
                    </Space>
                  )}
                  <div style={{
                    textAlign: "center",
                    wordWrap: "break-word",
                    overflowWrap: "break-word",
                    whiteSpace: "normal",
                  }}>
                    <Text
                      strong
                      style={{
                        fontSize: 18,
                        color: eventColor,
                        display: "block",
                        wordBreak: "normal",
                        whiteSpace: "normal",
                        lineHeight: 1.4,
                      }}
                    >
                      {event.eventType === "MATCH_STARTED" ? "🚀 Match Started" : "🏁 Match Completed"}
                    </Text>
                    
                    {event.description && (
                      <Text
                        type="secondary"
                        style={{
                          fontSize: 12,
                          display: "block",
                          marginTop: 6,
                          wordBreak: "normal",
                          whiteSpace: "normal",
                          lineHeight: 1.4,
                        }}
                      >
                        {event.description}
                      </Text>
                    )}
                  </div>
                </Card>
              </div>
            );
          }

          return (
            <div
              key={event.id}
              className={`timeline-event ${isHomeTeam ? 'timeline-event-home' : 'timeline-event-away'}`}
              style={{
                position: "relative",
                marginBottom: 16,
                display: "flex",
                alignItems: "center",
                justifyContent: isHomeTeam ? "flex-start" : "flex-end",
                paddingLeft: 16,
                paddingRight: 16,
              }}
            >
              {/* Home Team Event (Left Side) */}
              {isHomeTeam && (
                <>
                  <div
                    className="timeline-event-card-wrapper"
                    style={{
                      flex: "0 0 45%",
                      textAlign: "right",
                      paddingRight: 12,
                    }}
                  >
                    <Card
                      size="small"
                      hoverable
                      className="timeline-event-card"
                      style={{
                        background: `linear-gradient(135deg, ${eventColor}15 0%, ${eventColor}08 100%)`,
                        border: `2px solid ${eventColor}50`,
                        borderRadius: 12,
                        boxShadow: `0 4px 12px ${eventColor}20`,
                        position: "relative",
                        overflow: "hidden",
                        transition: "all 0.3s ease",
                      }}
                      bodyStyle={{ padding: 0 }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = "translateX(-4px)";
                        e.currentTarget.style.boxShadow = `0 6px 16px ${eventColor}30`;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = "translateX(0)";
                        e.currentTarget.style.boxShadow = `0 4px 12px ${eventColor}20`;
                      }}
                    >
                      {canChangeEvents && (
                        <Space size={4} style={{ position: "absolute", top: 4, left: 4, zIndex: 100 }}>
                          <Tooltip title="Edit Event">
                            <Button
                              type="text"
                              size="small"
                              icon={<EditOutlined />}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(event);
                              }}
                              style={{
                                padding: "4px 8px",
                                minWidth: 32,
                                height: 32,
                                background: "rgba(255, 255, 255, 0.95)",
                                boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
                                borderRadius: 4,
                                color: "rgba(0, 0, 0, 0.85)",
                              }}
                            />
                          </Tooltip>
                          <Tooltip title="Delete Event">
                            <Button
                              type="text"
                              danger
                              size="small"
                              icon={<DeleteOutlined />}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteEvent(event.id);
                              }}
                              style={{
                                padding: "4px 8px",
                                minWidth: 32,
                                height: 32,
                                background: "rgba(255, 255, 255, 0.95)",
                                boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
                                borderRadius: 4,
                              }}
                            />
                          </Tooltip>
                        </Space>
                      )}
                      <div
                        className="timeline-card-content"
                        style={{
                          display: "flex",
                          alignItems: "stretch",
                          minHeight: 70,
                        }}
                      >
                        {/* Text Content */}
                        <div
                          className="timeline-card-text"
                          style={{
                            flex: 1,
                            padding: "12px 16px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                            gap: 4,
                          }}
                        >
                          <Text
                            strong
                            style={{
                              fontSize: 13,
                              color: eventColor,
                              display: "block",
                              textAlign: "right",
                            }}
                          >
                            {event.eventType === "MATCH_STARTED" 
                              ? "Match Started" 
                              : event.eventType === "MATCH_COMPLETED"
                              ? "Match Completed"
                              : event.eventType.replace("_", " ")}
                          </Text>
                          {event.eventType !== "MATCH_STARTED" && event.eventType !== "MATCH_COMPLETED" && (
                            <Text
                              strong
                              style={{
                                fontSize: 14,
                                display: "block",
                                textAlign: "right",
                              }}
                            >
                              {event.playerName}
                            </Text>
                          )}
                          {event.eventType === "GOAL" && event.relatedPlayerName && (
                            <Text
                              style={{
                                fontSize: 12,
                                color: "#1890ff",
                                display: "block",
                                textAlign: "right",
                                marginTop: 2,
                                fontStyle: "italic",
                              }}
                            >
                              🎯 Assist: {event.relatedPlayerName}
                            </Text>
                          )}
                          {event.description && (
                            <Text
                              type="secondary"
                              style={{
                                fontSize: 11,
                                fontStyle: "italic",
                                display: "block",
                                textAlign: "right",
                                marginTop: 4,
                              }}
                            >
                              {event.description}
                            </Text>
                          )}
                        </div>
                        {/* Image taking full height */}
                        <div
                          className="timeline-card-image"
                          style={{
                            width: 80,
                            background: `linear-gradient(135deg, ${eventColor}25 0%, ${eventColor}15 100%)`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            borderLeft: `2px solid ${eventColor}30`,
                          }}
                        >
                          <img
                            src={getEventIcon(event.eventType)}
                            alt={event.eventType}
                            style={{
                              width: 48,
                              height: 48,
                              objectFit: "contain",
                            }}
                          />
                        </div>
                      </div>
                    </Card>
                  </div>

                  {/* Timeline Circle */}
                  <div
                    className="timeline-circle-wrapper"
                    style={{
                      position: "absolute",
                      left: "50%",
                      transform: "translateX(-50%)",
                      zIndex: 2,
                    }}
                  >
                    <div
                      className="timeline-circle"
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: "50%",
                        background: eventColor,
                        border: `4px solid ${token.colorBgContainer}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: `0 2px 8px ${eventColor}40`,
                      }}
                    >
                      <Text
                        strong
                        style={{
                          fontSize: 11,
                          color: "white",
                        }}
                      >
                        {formatEventTime(event)}
                      </Text>
                    </div>
                  </div>
                </>
              )}

              {/* Away Team Event (Right Side) */}
              {!isHomeTeam && (
                <>
                  {/* Timeline Circle */}
                  <div
                    className="timeline-circle-wrapper"
                    style={{
                      position: "absolute",
                      left: "50%",
                      transform: "translateX(-50%)",
                      zIndex: 2,
                    }}
                  >
                    <div
                      className="timeline-circle"
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: "50%",
                        background: eventColor,
                        border: `4px solid ${token.colorBgContainer}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: `0 2px 8px ${eventColor}40`,
                      }}
                    >
                      <Text
                        strong
                        style={{
                          fontSize: 11,
                          color: "white",
                        }}
                      >
                        {formatEventTime(event)}
                      </Text>
                    </div>
                  </div>

                  <div
                    className="timeline-event-card-wrapper"
                    style={{
                      flex: "0 0 45%",
                      textAlign: "left",
                      paddingLeft: 12,
                    }}
                  >
                    <Card
                      size="small"
                      hoverable
                      className="timeline-event-card"
                      style={{
                        background: `linear-gradient(135deg, ${eventColor}15 0%, ${eventColor}08 100%)`,
                        border: `2px solid ${eventColor}50`,
                        borderRadius: 12,
                        boxShadow: `0 4px 12px ${eventColor}20`,
                        position: "relative",
                        overflow: "hidden",
                        transition: "all 0.3s ease",
                      }}
                      bodyStyle={{ padding: 0 }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = "translateX(4px)";
                        e.currentTarget.style.boxShadow = `0 6px 16px ${eventColor}30`;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = "translateX(0)";
                        e.currentTarget.style.boxShadow = `0 4px 12px ${eventColor}20`;
                      }}
                    >
                      {canChangeEvents && (
                        <Space size={4} style={{ position: "absolute", top: 4, right: 4, zIndex: 100 }}>
                          <Tooltip title="Edit Event">
                            <Button
                              type="text"
                              size="small"
                              icon={<EditOutlined />}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(event);
                              }}
                              style={{
                                padding: "4px 8px",
                                minWidth: 32,
                                height: 32,
                                background: "rgba(255, 255, 255, 0.95)",
                                boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
                                borderRadius: 4,
                                color: "rgba(0, 0, 0, 0.85)",
                              }}
                            />
                          </Tooltip>
                          <Tooltip title="Delete Event">
                            <Button
                              type="text"
                              danger
                              size="small"
                              icon={<DeleteOutlined />}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteEvent(event.id);
                              }}
                              style={{
                                padding: "4px 8px",
                                minWidth: 32,
                                height: 32,
                                background: "rgba(255, 255, 255, 0.95)",
                                boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
                                borderRadius: 4,
                              }}
                            />
                          </Tooltip>
                        </Space>
                      )}
                      <div
                        className="timeline-card-content"
                        style={{
                          display: "flex",
                          alignItems: "stretch",
                          minHeight: 70,
                        }}
                      >
                        {/* Image taking full height */}
                        <div
                          className="timeline-card-image"
                          style={{
                            width: 80,
                            background: `linear-gradient(135deg, ${eventColor}25 0%, ${eventColor}15 100%)`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            borderRight: `2px solid ${eventColor}30`,
                          }}
                        >
                          <img
                            src={getEventIcon(event.eventType)}
                            alt={event.eventType}
                            style={{
                              width: 48,
                              height: 48,
                              objectFit: "contain",
                            }}
                          />
                        </div>
                        {/* Text Content */}
                        <div
                          className="timeline-card-text"
                          style={{
                            flex: 1,
                            padding: "12px 16px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                            gap: 4,
                          }}
                        >
                          <Text
                            strong
                            style={{
                              fontSize: 13,
                              color: eventColor,
                              display: "block",
                              textAlign: "left",
                            }}
                          >
                            {event.eventType === "MATCH_STARTED" 
                              ? "Match Started" 
                              : event.eventType === "MATCH_COMPLETED"
                              ? "Match Completed"
                              : event.eventType.replace("_", " ")}
                          </Text>
                          {event.eventType !== "MATCH_STARTED" && event.eventType !== "MATCH_COMPLETED" && (
                            <Text
                              strong
                              style={{
                                fontSize: 14,
                                display: "block",
                                textAlign: "left",
                              }}
                            >
                              {event.playerName}
                            </Text>
                          )}
                          {event.eventType === "GOAL" && event.relatedPlayerName && (
                            <Text
                              style={{
                                fontSize: 12,
                                color: "#1890ff",
                                display: "block",
                                textAlign: "left",
                                marginTop: 2,
                                fontStyle: "italic",
                              }}
                            >
                              🎯 Assist: {event.relatedPlayerName}
                            </Text>
                          )}
                          {event.description && (
                            <Text
                              type="secondary"
                              style={{
                                fontSize: 11,
                                fontStyle: "italic",
                                display: "block",
                                textAlign: "left",
                                marginTop: 4,
                              }}
                            >
                              {event.description}
                            </Text>
                          )}
                        </div>
                      </div>
                    </Card>
                  </div>
                </>
              )}
            </div>
          );
        })}
        </div>
      </div>

        <Modal
          title="Edit Match Event"
          open={isEditModalOpen}
          onCancel={() => {
            setIsEditModalOpen(false);
            setEditingEvent(null);
            form.resetFields();
          }}
          onOk={handleUpdateEvent}
          confirmLoading={isUpdating}
          okText="Save"
        >
          <Form form={form} layout="vertical">
            <Form.Item
              name="eventTime"
              label="Event Minute"
              rules={[{ required: true, message: "Minute is required" }]}
            >
              <InputNumber min={0} max={150} step={1} style={{ width: "100%" }} />
            </Form.Item>
          </Form>
        </Modal>

      <style>{`
        .timeline-container::-webkit-scrollbar {
          width: 4px;
        }
        .timeline-container::-webkit-scrollbar-track {
          background: transparent;
        }
        .timeline-container::-webkit-scrollbar-thumb {
          background: ${token.colorBorder};
          border-radius: 2px;
        }
        .timeline-container::-webkit-scrollbar-thumb:hover {
          background: ${token.colorBorderSecondary};
        }

        /* Mobile Responsive Styles */
        @media (max-width: 768px) {
          .timeline-dotted-line {
            display: none !important;
          }

          .timeline-header {
            flex-wrap: wrap;
          }

          .timeline-header span {
            font-size: 14px !important;
          }

          .timeline-container {
            max-height: 450px !important;
          }

          .timeline-event {
            padding-left: 8px !important;
            padding-right: 8px !important;
            margin-bottom: 12px !important;
          }

          .timeline-event-card-wrapper {
            flex: 0 0 100% !important;
            padding-left: 0 !important;
            padding-right: 0 !important;
            text-align: center !important;
          }

          .timeline-event-home .timeline-event-card-wrapper {
            padding-right: 0 !important;
          }

          .timeline-event-away .timeline-event-card-wrapper {
            padding-left: 0 !important;
          }

          .timeline-circle-wrapper {
            display: none !important;
          }

          .timeline-card-content {
            min-height: 60px !important;
          }

          .timeline-card-text {
            padding: 8px 12px !important;
            font-size: 12px !important;
          }

          .timeline-card-text .ant-typography {
            font-size: 12px !important;
          }

          .timeline-card-text strong {
            font-size: 12px !important;
          }

          .timeline-card-image {
            width: 60px !important;
          }

          .timeline-card-image img {
            width: 36px !important;
            height: 36px !important;
          }

          .timeline-system-event {
            padding-left: 12px !important;
            padding-right: 12px !important;
            min-height: 60px !important;
          }

          .timeline-system-card {
            width: 90% !important;
            margin-top: 20px !important;
            margin-bottom: 16px !important;
          }

          .timeline-system-card .ant-card-body {
            padding: 12px 16px !important;
          }

          .timeline-circle-system {
            width: 40px !important;
            height: 40px !important;
          }

          .timeline-circle-system .ant-typography {
            font-size: 10px !important;
          }
        }

        @media (max-width: 480px) {
          .timeline-header span {
            font-size: 13px !important;
          }

          .timeline-header .ant-tag {
            font-size: 10px !important;
          }

          .timeline-container {
            max-height: 400px !important;
          }

          .timeline-event {
            padding-left: 4px !important;
            padding-right: 4px !important;
            margin-bottom: 10px !important;
          }

          .timeline-card-text {
            padding: 6px 8px !important;
            font-size: 11px !important;
          }

          .timeline-card-text .ant-typography {
            font-size: 11px !important;
          }

          .timeline-card-text strong {
            font-size: 11px !important;
          }

          .timeline-card-image {
            width: 50px !important;
          }

          .timeline-card-image img {
            width: 30px !important;
            height: 30px !important;
          }

          .timeline-system-event {
            padding-left: 8px !important;
            padding-right: 8px !important;
            min-height: 50px !important;
          }

          .timeline-system-card {
            width: 95% !important;
            margin-top: 16px !important;
            margin-bottom: 12px !important;
          }

          .timeline-system-card .ant-card-body {
            padding: 10px 12px !important;
          }

          .timeline-system-card .ant-typography {
            font-size: 14px !important;
          }

          .timeline-circle-system {
            width: 36px !important;
            height: 36px !important;
          }

          .timeline-circle-system .ant-typography {
            font-size: 9px !important;
          }

          .timeline-event-card .ant-btn {
            padding: 2px 6px !important;
            min-width: 28px !important;
            height: 28px !important;
          }
        }
      `}</style>
    </div>
  );
}
