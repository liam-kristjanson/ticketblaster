import { useContext, useEffect, useState } from "react";
import { Button, Container, Form, Image, Modal, Spinner, Table } from "react-bootstrap";
import { Link, Navigate, useLocation, useNavigate } from "react-router"
import type { ServerMessage, Ticket, TicketEvent } from "types";
import ServerResponseContainer from "~/components/ServerResopnseContainer";
import { AuthContext } from "~/context/authContext";

export default function EventDashboard() {

    const navigate = useNavigate();

    const { user } = useContext(AuthContext);
    if (!user) return <Navigate to="/login"/>

    const [event, setEvent] = useState<TicketEvent>(useLocation().state.event);

    if (!event) return <>
        <h1>Error loading event details! Please try again</h1>
    </>

    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [ticketsLoading, setTicketsLoading] = useState<boolean>(false);
    const [ticketLoadMsg, setTicketLoadMsg] = useState<ServerMessage>(['', 'info']);

    const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
    const [isEventDeleting, setIsEventDeleting] = useState<boolean>(false);
    const [eventDeletionMsg, setEventDeletionMsg] = useState<ServerMessage>(['', 'info'])

    const [isImageSaving, setIsImageSaving] = useState<boolean>(false);
    const [imageSaveMessage, setImageSaveMessage] = useState<ServerMessage>(["", "info"]);

    function handleDeleteEvent() {
        setIsEventDeleting(true);
        setEventDeletionMsg(['', 'info']);

        fetch(import.meta.env.VITE_SERVER + "/event?eventId=" + event._id, {
            method: "DELETE",
            headers: {
                Authorization: user?.authToken ?? ""
            }
        })
        .then(response => {
            response.json().then(responseJson => {
                if (response.ok) {
                    setEventDeletionMsg([responseJson.message ?? "Success", "success"]);
                    setTimeout(() => {
                        navigate('/host');
                    }, 3000)
                } else {
                    setEventDeletionMsg([responseJson.error ?? "An error occured while deleting event.", 'danger']);
                }
            })
        })
        .catch(err => {
            console.error(err);
            setEventDeletionMsg(["An unexpected error occured while deleting event", "danger"]);
        })
        .finally(() => {
            setIsEventDeleting(false);
        })
    }

    useEffect(() => {
        setTicketsLoading(true);

        fetch(import.meta.env.VITE_SERVER + "/host/tickets?eventId=" + event._id, {
            method: "GET",
            headers: {
                authorization: user.authToken
            }
        })
        .then(response => {
            response.json().then(responseJson => {
                if (response.ok) {
                    setTickets(responseJson);
                    console.log("Fetched tickets: ", responseJson);
                } else {
                    setTicketLoadMsg([responseJson.error ?? "An error occured while loading tickets", "danger"]);
                }
            })
        })
        .catch(err => {
            console.error(err);
            setTicketLoadMsg(["An unexpected error occured while loading tickets.", "danger"]);
        })
        .finally(() => {
            setTicketsLoading(false);
        })
    }, [user])

    function handleSaveEventImage(e: React.SubmitEvent<HTMLFormElement>) {
        console.log("Handling event image save...");
        e.preventDefault();

        setIsImageSaving(true);

        const formData = new FormData(e.currentTarget);

        fetch(import.meta.env.VITE_SERVER + "/host/event/image?id=" + event._id,
            {
                method: "POST",
                headers: {
                    "Authorization" : user?.authToken ?? ""
                },
                body: formData,
            }
        )
        .then(response => {
            response.json().then(responseJson => {
                if (response.ok) {
                    setImageSaveMessage([responseJson.message ?? "Success", "success"]);
                    if (responseJson.event) {
                        setEvent(responseJson.event);
                    }
                } else {
                    setImageSaveMessage([responseJson.error ?? "An error occured while saving image.", "danger"]);
                }
            })
            .catch(err => {
                setImageSaveMessage(["An unexpected error occured while saving image", "danger"]);
            })
        })
        .catch(err => {
            console.error(err);
            setImageSaveMessage(["An unexpected error occured while saving image", "danger"]);
        })
        .finally(() => {
            setIsImageSaving(false);
        })


    }

    return <>
        <Container>

            <Link to="/host">Back to dashboard</Link>

            <h1>Event Dashboard : {event.title}</h1>
            <hr/>

            <h3>Statistics</h3>
            {/* TODO: Calculate this on backend instead */}
            <p>Tickets sold/available: {tickets.filter(ticket => {return ticket.status == "sold"}).length} / {tickets.length}</p>

            <p>Scanned attendance: {tickets.filter(ticket => {return ticket.isScanned}).length}</p>

            <p>Venue capacity: {event.venue.capacity}</p>
            <hr/>

            <h3>Venue</h3>

            <p>
                Name: {event.venue.name}
            </p>

            <p>
                Address: {event.venue.address}
            </p>

            <p>
                Capacity: {event.venue.capacity}
            </p>
            <hr/>

            <h3>Image</h3>

            <p>
                <a href={import.meta.env.VITE_IMAGE_SOURCE + "/" + event.image} target="blank">{event.image}</a>
            </p>
            
            <Image src={import.meta.env.VITE_IMAGE_SOURCE + "/" + event.image} width={128} height={128}/>

            <Form className="mb-3" id="update-event-image-form" onSubmit={(e: React.SubmitEvent<HTMLFormElement>) => {handleSaveEventImage(e)}}>
                <Form.Group className="mb-3">
                    <Form.Label>Update Image</Form.Label>
                    <Form.Control type="file" name="event-img" multiple={false} accept=".png, .jpg, .jpeg"/>
                </Form.Group>

                
                {isImageSaving ? <>
                    <Spinner/>Saving image...
                </> : <>
                    <Button variant="primary" className="mb-3" type="submit">Save Image</Button>
                </>}

                

                {imageSaveMessage && <ServerResponseContainer response={imageSaveMessage}/>}
            </Form>

            <h3>Tickets:</h3>
            <Table striped bordered hover>
                <thead>
                    <tr>
                        <th>
                            ID
                        </th>

                        <th>
                            Status
                        </th>

                        <th>
                            Scan Code
                        </th>

                        <th>
                            Is Scanned?
                        </th>
                    </tr>
                </thead>

                <tbody>
                    {ticketsLoading ? (
                        <tr>
                            <td colSpan={100}>
                                <Spinner/> Loading tickets...
                            </td>
                        </tr>
                    ) : tickets.map(ticket => (
                        <tr key={ticket._id}>
                            <td>
                                {ticket._id}
                            </td>

                            <td>
                                {ticket.status}
                            </td>

                            <td>
                                {ticket.scanCode}
                            </td>

                            <td>
                                {ticket.isScanned ? "Yes" : "No"}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </Table>

            <hr/>

            <h3>Event Management</h3>

            <Button className="mb-5" onClick={() => {setShowDeleteModal(true)}} size={"lg"} variant="danger">Delete Event</Button>
        </Container>

        <Modal show={showDeleteModal} onHide={() => {setShowDeleteModal(false)}}>
            <Modal.Header closeButton>
                <Modal.Title>Delete {event.title}?</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                <p>
                    Are you sure you want to delete this event? This action cannot be undone. All created tickets will also be deleted.
                </p>

                <h5>Event Details</h5>
                <hr/>

                <p>
                    Title: {event.title}
                </p>

                <p>
                    Venue: {event.venue.name}
                </p>

                <p>
                    Date: {new Date(event.startTime).toLocaleDateString()}
                </p>

                <p>
                    Time: {new Date(event.startTime).toLocaleTimeString()}
                </p>
            </Modal.Body>

            <Modal.Footer>
                {isEventDeleting ? (
                    <>
                        <Spinner/> Deleting event...
                    </>
                ) : (
                    <>
                        <Button variant="secondary">Cancel</Button>
                        <Button variant="danger" onClick={() => {handleDeleteEvent()}}>Delete {event.title}</Button>
                    </>
                )}

                <ServerResponseContainer response={eventDeletionMsg}/>
            </Modal.Footer>
        </Modal>
    </>
}